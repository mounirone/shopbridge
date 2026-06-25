# Database Schema

ShopBridge's schema lives in [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma) — this document is a narrative map of it, not a duplicate of the field list. Read the schema file for exact types/defaults; read this for *why* it's shaped this way.

## Entity groups

### 1. Identity & billing
`User` → `MerchantMember` → `Merchant` → `Subscription`

- A `User` can belong to multiple `Merchant`s (agencies managing several stores), via `MerchantMember.role` (`OWNER` / `ADMIN` / `MEMBER` / `READ_ONLY`).
- `Subscription` is 1:1 with `Merchant`, not per-store — billing is at the account level even though sync entitlements (`ordersIncludedPerMo`) are enforced per checkout request across all of a merchant's stores combined.
- `Merchant.stripeCustomerId` and `Subscription.stripeSubscriptionId` are the only Stripe-side identifiers stored; everything else (payment methods, invoices) stays in Stripe and is reached via the Billing Portal.

### 2. Store pairing
`Store` → `WooStore` (1:1) + `ShopifyStore` (1:1)

- `Store` is the logical "this Woo site is paired with this Shopify shop" record — it's also the API-key boundary (`apiKeyHash`/`apiKeyPrefix`/`secretHash` live here, not on the User), because the WordPress plugin authenticates as a *store*, not as a person.
- Splitting `WooStore`/`ShopifyStore` into their own tables (rather than columns on `Store`) keeps platform-specific credentials and sync toggles isolated, and means a `Store` can exist mid-setup with only one side connected without nullable-everything columns.
- Credentials (`consumerKeyEnc`, `consumerSecretEnc`, `accessTokenEnc`, `storefrontTokenEnc`) are AES-256-GCM ciphertext (see `common/utils/encryption.util.ts`), never plaintext at rest.

### 3. Catalog & mapping
`Product` → `ProductVariant`, both → `ProductMapping`

- `Product`/`ProductVariant` are a *mirror* of WooCommerce's catalog (pushed by the plugin), not Shopify's — Shopify is queried live via the Admin API when needed (see `ShopifyProductClient`) rather than fully mirrored, since Shopify product data isn't this system's source of truth.
- `ProductMapping` is the join: one row per Woo product/variant, pointing at a Shopify product/variant GID. `method` (`AUTO_SKU` / `MANUAL`) and `status` (`MAPPED` / `CONFLICT` / `UNMAPPED`) exist so the dashboard can distinguish "the system is confident in this match" from "a human confirmed this match" from "this needs a human."
- Deliberately **not auto-resolved**: if two Shopify variants share a SKU, the mapping is left `CONFLICT` rather than guessed — guessing wrong here means routing a customer's payment to the wrong product.

### 4. Transactions
`Order` → `OrderItem`

- `Order.wooOrderId` and `Order.shopifyOrderId`/`shopifyCheckoutId` are both nullable-by-stage: a row is created at checkout time with only the Woo side populated, then gains the Shopify side once `orders/create` arrives via webhook.
- Idempotency keys: checkout creation upserts on `(storeId, wooOrderId)`; webhook processing upserts on `(storeId, shopifyEventId)` — see `webhook_events` below. Without both, a retried request or a redelivered webhook could double-process an order.

### 5. Operational tables
`WebhookEvent`, `InventoryLog`, `AuditLog`

- `WebhookEvent` is the dedupe + audit trail for every inbound Shopify webhook — `status` (`RECEIVED` → `QUEUED` → `PROCESSED` / `FAILED`) lets the Logs page show exactly where a stuck event is.
- `InventoryLog` is one row per stock write-back attempt (Shopify → Woo direction), with `appliedAt`/`errorMessage` — this is what powers the Inventory page's "stock differences" view: any row with `appliedAt: null` is a write-back that hasn't succeeded yet.
- `AuditLog` is a flat, append-only table for "what changed and who did it" (store connected, plan changed, member invited) — intentionally schemaless-ish (`metadata Json?`) since audit events vary widely in shape.

## Multi-tenancy

Every tenant-scoped table carries `storeId` (and transitively `merchantId` via `Store`). There is no row-level security at the Postgres level in this blueprint — tenant isolation is enforced in the Prisma query layer (every service method takes a `merchantId` and includes it in `where`). For a stricter posture, see the note in `docs/deployment-guide.md` about enabling Postgres RLS as a defense-in-depth layer.

## Why Prisma, not raw SQL / TypeORM

- Schema-as-code with generated, fully-typed client matches NestJS's DI-friendly style better than TypeORM's decorator-heavy entities for a schema this large.
- Migration history (`prisma/migrations/`) is reviewable in PRs — every schema change is a readable SQL diff, not a black-box `synchronize: true`.
- One place (`analytics.service.ts`'s revenue timeseries query) drops to raw SQL via `Prisma.sql` for date-bucketing Postgres doesn't have a clean query-builder equivalent for — that's the exception, not the pattern.
