# WooCommerce Integration Flow

Unlike Shopify, there's no OAuth install for WooCommerce — WooCommerce's REST API uses long-lived consumer key/secret pairs that the merchant generates themselves (WooCommerce → Settings → Advanced → REST API) and pastes into the ShopBridge dashboard. This document covers the plugin side and the two directions of sync.

## Connecting

1. Merchant generates a WooCommerce REST API key pair with **Read/Write** permissions in their WP admin.
2. Merchant pastes Site URL + consumer key + consumer secret into the dashboard's Settings page (`ConnectWooCommerceCard`).
3. `POST /woocommerce/connect` (`WooCommerceService.connect`) immediately test-calls `GET /wp-json/wc/v3/products?per_page=1` with those credentials before persisting anything — a typo'd key fails the dashboard form with a clear message instead of surfacing later as a mysterious checkout failure.
4. Credentials are AES-256-GCM encrypted and stored on `WooStore`; `Store.status` flips to `ACTIVE`.

Separately, the merchant installs and activates the **ShopBridge Connector** WordPress plugin, then enters the **ShopBridge API key** (issued when the `Store` row was created in the dashboard — see `MerchantService.createStore`) into the plugin's own settings page. This is a *different* credential pair than the WooCommerce REST API key: the WooCommerce key lets *ShopBridge* call *WooCommerce*; the ShopBridge API key lets the *plugin* call *ShopBridge*. Both directions need their own auth.

## Direction 1: WooCommerce → ShopBridge (product sync)

- **Reactive**: `class-sb-product-sync.php` hooks `woocommerce_new_product` / `woocommerce_update_product` and pushes the single changed product immediately via `POST /products/sync`.
- **Scheduled**: a daily WP-Cron job (`class-sb-cron.php`) re-syncs the entire catalog in batches of 50 — a safety net for anything the save hooks might miss (bulk edits, import plugins, direct DB changes).
- **Manual**: the plugin settings page's "Force Inventory & Product Sync" button triggers the same full-catalog sync on demand.

Each push includes current stock quantity, so a brand-new product mapping starts from a correct stock baseline rather than `0`.

On the backend, `ProductSyncService.upsertWooProduct()` upserts the `Product`/`ProductVariant` rows, then immediately runs `autoMapBySku()` — matching against Shopify variants by SKU. A single match → `MAPPED`; multiple matches → `CONFLICT` (left for manual review, see Products page); no match → `UNMAPPED`.

## Direction 2: ShopBridge → WooCommerce (order status + inventory write-back)

This direction uses the WooCommerce REST API directly (`WooCommerceWritebackClient`), **not** the plugin — the plugin has no role here beyond having been the thing that created the order in the first place. Two consumers write back:

- **`OrderSyncConsumer`**: on `orders/paid`/`orders/fulfilled`/`orders/cancelled`/`refunds/create` webhooks, updates the WooCommerce order's status, stamps `_shopbridge_shopify_order_id` / `_shopbridge_shopify_order_name` meta (which `class-sb-order-sync.php` surfaces as a "View in Shopify" link in WP admin), and adds an order note on payment confirmation.
- **`InventorySyncConsumer`**: on `inventory_levels/update` webhooks, resolves the Shopify inventory item to a `ProductMapping`, then calls `PUT /products/{id}` (or `/products/{id}/variations/{id}` for variable products) to update WooCommerce's stock quantity.

## The checkout handoff itself

This is the one piece that *is* plugin-driven: `class-sb-checkout.php` implements `SB_Checkout_Gateway extends WC_Payment_Gateway`. Implementing it as a payment gateway (rather than hooking `woocommerce_checkout_order_processed` and trying to hijack the post-checkout redirect) means it integrates with WooCommerce's existing payment-method selection UI, works with the block-based checkout the same way Stripe/PayPal gateways do, and gets order-status-transition behavior for free.

`process_payment($order_id)` is called once the Woo order object exists (status `pending`). It builds the checkout payload from the order, calls `POST /checkout/create`, sets the order to `on-hold` ("awaiting payment via Shopify"), and returns `{ result: 'success', redirect: <Shopify checkout URL> }` — WooCommerce handles the actual browser redirect.

## Why stock is "pushed" from Woo but "pulled" by Shopify

Initial stock baselines flow Woo → ShopBridge (via product sync) because Woo is where the merchant's actual inventory data lives before a store ever connects to Shopify. But once live, the *write-back* direction reverses: Shopify is treated as the authoritative stock count, because Shopify Checkout is where the sale actually happens — a sale completing on Shopify is the ground-truth inventory event, and WooCommerce's displayed stock is a mirror of it, not the other way around.
