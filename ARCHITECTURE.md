# ShopBridge — System Architecture

> "Use WooCommerce as your storefront and Shopify as your payment engine."

ShopBridge lets a WooCommerce store keep its storefront, content, SEO, and customer
experience on WordPress, while routing the actual transaction — cart, payment,
tax, fraud screening — through Shopify Checkout. This document is the system-level
blueprint: how the three components fit together, how data flows, and the
decisions that make the platform safe to run at 10,000-store scale.

## 1. The three components

```
┌─────────────────────┐        ┌──────────────────────────┐        ┌─────────────────────┐
│   WordPress Store    │  API   │      ShopBridge SaaS      │  API   │   Shopify Store      │
│  (Merchant-owned)     │◄──────►│   (NestJS / Postgres /    │◄──────►│  (Merchant-owned,     │
│                       │ HTTPS  │   Redis / RabbitMQ)       │ HTTPS  │   Checkout only)      │
│  ShopBridge Connector │        │                            │        │                       │
│  plugin (PHP)         │        │  Multi-tenant control      │        │  Storefront/Admin API │
└──────────┬────────────┘        │  plane + sync engine       │        └──────────┬────────────┘
           │                     └──────────────┬─────────────┘                   │
           │  Customer browses,                  │ Webhooks (orders, refunds,      │ Checkout UI,
           │  adds to cart on Woo                 │ fulfillment, inventory)         │ payment, tax
           ▼                                      ▼                                 ▼
     Customer's Browser  ───────── redirected to ─────────►  Shopify-hosted Checkout
```

* **WordPress Plugin ("ShopBridge Connector")** — lives in the merchant's store. Owns
  product data as the source of truth, intercepts the WooCommerce checkout flow, and
  reflects order/inventory status back into wp-admin so the merchant never has to leave
  WooCommerce to fulfill an order.
* **SaaS Backend** — multi-tenant control plane. Holds the mapping between a Woo store and
  its Shopify shop, brokers checkout session creation, ingests Shopify webhooks, and is the
  single source of truth for sync state, billing, and analytics across all merchants.
* **Dashboard** — the merchant-facing (and, in a future phase, admin-facing) UI for
  connecting stores, reviewing product mappings, investigating sync failures, and
  managing billing.

Each component is independently deployable and independently scalable. The plugin is
the only piece of code that runs on infrastructure ShopBridge does not control, so it
is intentionally thin: it talks to one API (ours), never directly to Shopify.

## 2. The core transaction flow

This is the flow the entire business depends on — it must be fast (sub-2s to redirect),
idempotent, and recoverable if any single step fails.

```
 1. Customer clicks "Place Order" on WooCommerce checkout page
        │
        ▼
 2. Plugin (class-sb-checkout.php) intercepts via woocommerce_checkout_order_processed,
    creates a WooCommerce order in `pending` / `on-hold` status (never `processing` yet —
    we don't know payment succeeded)
        │
        ▼
 3. Plugin POSTs an order payload to SaaS:  POST /v1/checkout/create
    { external_order_id, line_items[], customer{}, shipping{}, discounts[], currency }
        │
        ▼
 4. SaaS Checkout Module:
      a. Resolves merchant + their connected Shopify shop from the API key
      b. Resolves each Woo line item to a Shopify variant via the Product Mapping table
         (auto-mapped by SKU, or manually mapped by the merchant)
      c. Calls Shopify's Cart/Checkout (Storefront API `cartCreate` +
         `cartBuyerIdentityUpdate`, or Draft Order API for B2B/custom-price flows)
      d. Persists an Order record locally with status `awaiting_payment`, storing both
         the WooCommerce order ID and the Shopify cart/checkout ID (the join key for
         every webhook that follows)
      e. Returns { checkout_url, shopbridge_order_id }
        │
        ▼
 5. Plugin redirects the customer's browser to checkout_url (Shopify-hosted)
        │
        ▼
 6. Customer pays on Shopify. Shopify becomes the system of record for payment,
    fraud analysis, and tax calculation for this transaction.
        │
        ▼
 7. Shopify fires webhooks (orders/create, orders/paid, ...) to
    POST /v1/webhooks/shopify
        │
        ▼
 8. Webhook Module verifies HMAC signature → publishes a normalized event onto
    RabbitMQ (`shopify.orders.paid`, etc.) → returns 200 immediately (webhook
    handlers must never block on downstream work — Shopify retries on non-2xx
    and on timeout, which can create duplicate processing if we're slow)
        │
        ▼
 9. Orders Module consumer picks the event off the queue, updates the local Order
    record's status, and calls back into the WooCommerce REST API
    (PUT /wp-json/wc/v3/orders/{id}) to flip the Woo order to `processing` /
    `completed` / `refunded` as appropriate
        │
        ▼
10. Plugin's Order Sync listener (or the next admin page load) reflects the new
    status in wp-admin. Merchant fulfills as normal in WooCommerce, or fulfillment
    can be driven from Shopify and synced back via `orders/fulfilled`.
```

**Why a queue between webhook ingestion and WooCommerce write-back:** WooCommerce's
REST API lives on commodity merchant hosting with no SLA. If we called it synchronously
inside the webhook handler, a slow or down Woo site would block the worker that's
supposed to be acknowledging Shopify's webhook, causing Shopify to retry and pile up
duplicate events. Decoupling means a flaky Woo host degrades gracefully (events queue
and retry) instead of cascading into webhook-processing backlog for every other tenant.

## 3. Multi-tenancy model

Every table that holds merchant-specific data is scoped by `merchantId`/`storeId`.
There is no shared mutable state between tenants except:

* Aggregate, anonymized analytics (opt-in, future phase)
* The product mapping cache (Redis), namespaced per store

API requests from the plugin authenticate with a per-store API key (`sk_live_...`)
that resolves to exactly one `WooStore`. Webhooks from Shopify authenticate via HMAC
using a per-shop webhook secret stored on the `ShopifyStore` record — this is what
lets us resolve "which tenant does this webhook belong to" before doing any other
work.

## 4. Failure domains and idempotency

* **Checkout creation** is idempotent on `external_order_id` (the WooCommerce order
  ID) — a retried plugin request returns the existing checkout URL rather than
  creating a duplicate Shopify cart.
* **Webhook processing** is idempotent on `(shopify_shop_domain, webhook_id)`,
  recorded in the `WebhookEvent` table before any side effect runs, so duplicate
  deliveries (which Shopify's at-least-once delivery guarantees you will see) are
  no-ops on replay.
* **WooCommerce write-back** retries with exponential backoff (via the queue's
  dead-letter + retry policy) and surfaces failures in the merchant's Logs page
  rather than silently dropping them — a missed `orders/paid` webhook write-back
  means a merchant ships nothing for a paid order, which is the platform's single
  worst failure mode, so this path gets the most operational attention (alerting,
  retry budget, manual-replay tooling).

## 5. Why this split (and not e.g. embedding Shopify Checkout directly in Woo)

Shopify does not allow its hosted Checkout to be iframed for payment steps, and
merchants on Shopify's plan tiers below Plus cannot White-label checkout domains
arbitrarily — so a clean handoff-redirect model (rather than embedding) is both
the only technically supported integration shape and the simplest to keep PCI scope
out of WordPress entirely. WordPress/WooCommerce never touches card data; Shopify
does. This also means ShopBridge itself never touches card data — it only ever
sees order metadata, which substantially shrinks our own compliance surface.

## 6. See also

* [`docs/database-schema.md`](docs/database-schema.md) — full Prisma schema and design rationale
* [`docs/api-specification.md`](docs/api-specification.md) — endpoint contracts (full spec in `docs/openapi.yaml`)
* [`docs/queue-architecture.md`](docs/queue-architecture.md) — RabbitMQ topology, retry/DLQ policy
* [`docs/shopify-integration-flow.md`](docs/shopify-integration-flow.md)
* [`docs/woocommerce-integration-flow.md`](docs/woocommerce-integration-flow.md)
* [`docs/deployment-guide.md`](docs/deployment-guide.md) — VPS, Docker Swarm, Kubernetes
* [`docs/mvp-roadmap.md`](docs/mvp-roadmap.md) / [`docs/production-roadmap.md`](docs/production-roadmap.md)
* [`docs/monetization-strategy.md`](docs/monetization-strategy.md)
