# Shopify Integration Flow

ShopBridge talks to Shopify in three distinct flows. They use different APIs and different credentials, which is a common source of confusion — this doc is here to keep them straight.

## 1. App install (OAuth) — `ShopifyService` / `ShopifyOAuthClient`

```
Dashboard                Backend                      Shopify
   │ "Connect Shopify"       │                            │
   ├─ GET /shopify/connect ─►│                            │
   │  ?storeId&shopDomain    │ builds signed state JWT     │
   │◄─ { authorizeUrl } ─────┤                            │
   │ redirect browser ───────┼───────────────────────────►│
   │                         │      merchant approves       
   │                         │◄───── redirect w/ code ─────┤
   │                         │ GET /shopify/callback        
   │                         │ verify HMAC + state           
   │                         ├─ POST /admin/oauth/access_token ─►
   │                         │◄───────── access_token ──────┤
   │                         ├─ POST storefront_access_tokens ─►
   │                         │◄────── storefront_token ─────┤
   │                         ├─ POST /webhooks.json × 7 ────►
   │                         │ persist ShopifyStore           
   │◄── redirect to dashboard ┤
```

Two tokens come out of this flow, for two different APIs:

| Token | API it's for | Used by |
|---|---|---|
| Admin API access token | Admin API (products, orders, inventory, webhook management) | `ShopifyProductClient`, `ShopifyInventoryClient`, webhook registration |
| Storefront access token | Storefront API (Cart) | `ShopifyCartClient` — this is what actually creates the checkout |

They're requested and stored separately (`accessTokenEnc`, `storefrontTokenEnc` on `ShopifyStore`) because a Storefront token has a deliberately narrower scope (it can't read order history or modify products) — using the Admin token for checkout creation would be over-privileged for that operation.

**`state` JWT**: signed with `SHOPIFY_OAUTH_STATE_SECRET`, 10-minute expiry, carries `{ merchantId, storeId, shopDomain }`. This is what lets `/shopify/callback` (a route Shopify calls directly, with no session) know which `Store` row the install belongs to, while still being tamper-evident — a forged `state` won't verify, and a `state` for a different `shop` than the one in the callback query is rejected.

## 2. Checkout creation — `CheckoutService` / `ShopifyCartClient`

This is the real-time path, triggered by a customer clicking "Place order" in WooCommerce. See `ARCHITECTURE.md` for the full 10-step diagram; the Shopify-specific part is:

1. `CheckoutService` resolves each Woo line item to a Shopify variant GID via `ProductMapping`.
2. `ShopifyCartClient.createCart()` calls the Storefront API's `cartCreate` mutation with those variant IDs, plus a cart **attribute** `woo_order_id: <id>`.
3. Shopify returns a `checkoutUrl` — the plugin redirects the customer's browser there.

The `woo_order_id` cart attribute is load-bearing: cart attributes carry through to the resulting `Order`'s `note_attributes` once the customer completes payment, and that's the *only* way `OrderSyncConsumer` can map an incoming `orders/create` webhook back to the WooCommerce order it started from (Shopify has no concept of "this order originated from an external order ID" otherwise).

## 3. Webhooks — `WebhooksController` / `OrderSyncConsumer` / `InventorySyncConsumer` / `ProductSyncConsumer`

Seven topics are registered at install time (see `shopify-oauth.client.ts`'s `WEBHOOK_TOPICS`): `orders/create`, `orders/paid`, `orders/fulfilled`, `orders/cancelled`, `refunds/create`, `inventory_levels/update`, `products/update`. All point at one endpoint, `/v1/webhooks/shopify` — the topic arrives in the `X-Shopify-Topic` header rather than being baked into the URL, which means adding a new topic is a one-line change to `WEBHOOK_TOPICS` and `SUPPORTED_TOPICS`, not a new route.

Every webhook request is HMAC-verified using the app's client secret (`shopify-hmac.util.ts`) over the **raw** request body — this is why `main.ts` boots Nest with `rawBody: true` rather than relying on the parsed JSON body, since HMAC verification fails if even whitespace differs from what Shopify signed.

From there, see `queue-architecture.md` for what happens after the webhook is accepted (HTTP 200 returned immediately; processing happens asynchronously via RabbitMQ).

## API version pinning

All Admin/Storefront API calls in this codebase pin `2025-01` explicitly (rather than `unstable` or omitting the version). Shopify deprecates API versions on a fixed schedule — pinning means a Shopify-side deprecation surfaces as a scheduled, plannable upgrade (bump one constant, test, deploy) rather than a surprise production break.
