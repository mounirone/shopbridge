=== ShopBridge Connector ===
Contributors: shopbridge
Tags: woocommerce, shopify, checkout, payments, sync
Requires at least: 6.0
Tested up to: 6.7
Requires PHP: 8.0
WC requires at least: 7.0
WC tested up to: 9.0
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Use WooCommerce as your storefront and Shopify Checkout as your payment engine.

== Description ==

ShopBridge Connector links your WooCommerce store to a ShopBridge account, letting you:

* Keep browsing and product pages on WooCommerce
* Hand off checkout to a secure, Shopify-hosted payment page
* Automatically sync product catalog, orders, and inventory between the two platforms

This plugin is the WooCommerce-side component of the ShopBridge platform. You'll also need a ShopBridge account and a connected Shopify store — see https://shopbridge.io.

== Installation ==

1. Upload the `shopbridge-connector` folder to `/wp-content/plugins/`, or install via the Plugins screen.
2. Activate the plugin.
3. Go to WooCommerce → ShopBridge and enter the Store ID and API key from your ShopBridge dashboard.
4. Enable "ShopBridge (Shopify Checkout)" under WooCommerce → Settings → Payments.

== Frequently Asked Questions ==

= Does this replace WooCommerce Payments? =

Yes — when enabled, the ShopBridge gateway sends customers to Shopify Checkout instead of WooCommerce's own payment form. You can leave other gateways active and disabled simultaneously if you want to test before fully switching over.

= What happens to existing orders? =

Orders placed before connecting ShopBridge are untouched. Only orders placed through the ShopBridge gateway are sent to Shopify for payment.

== Changelog ==

= 1.0.0 =
* Initial release: checkout handoff, product sync, order status write-back, inventory sync.
