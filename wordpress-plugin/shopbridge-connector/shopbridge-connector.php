<?php
/**
 * Plugin Name:       ShopBridge Connector
 * Plugin URI:        https://shopbridge.io
 * Description:       Use WooCommerce as your storefront and Shopify Checkout as your payment engine. Connects this store to your ShopBridge account for product mapping, checkout handoff, order sync, and inventory sync.
 * Version:           1.0.0
 * Requires at least: 6.0
 * Requires PHP:      8.0
 * WC requires at least: 7.0
 * Author:            ShopBridge
 * Author URI:        https://shopbridge.io
 * License:           GPL v2 or later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       shopbridge-connector
 *
 * @package ShopBridge
 */

defined( 'ABSPATH' ) || exit; // no direct access

define( 'SHOPBRIDGE_VERSION', '1.0.0' );
define( 'SHOPBRIDGE_PLUGIN_FILE', __FILE__ );
define( 'SHOPBRIDGE_PLUGIN_DIR', plugin_dir_path( __FILE__ ) );
define( 'SHOPBRIDGE_PLUGIN_URL', plugin_dir_url( __FILE__ ) );

/**
 * Bail early with an admin notice if WooCommerce isn't active, rather
 * than fataling on a missing WC_* class somewhere mid-request.
 */
function shopbridge_missing_woocommerce_notice(): void {
	echo '<div class="notice notice-error"><p>';
	esc_html_e( 'ShopBridge Connector requires WooCommerce to be installed and active.', 'shopbridge-connector' );
	echo '</p></div>';
}

function shopbridge_init(): void {
	if ( ! class_exists( 'WooCommerce' ) ) {
		add_action( 'admin_notices', 'shopbridge_missing_woocommerce_notice' );
		return;
	}

	require_once SHOPBRIDGE_PLUGIN_DIR . 'includes/class-sb-settings.php';
	require_once SHOPBRIDGE_PLUGIN_DIR . 'includes/class-sb-api-client.php';
	require_once SHOPBRIDGE_PLUGIN_DIR . 'includes/class-sb-product-sync.php';
	require_once SHOPBRIDGE_PLUGIN_DIR . 'includes/class-sb-checkout.php';
	require_once SHOPBRIDGE_PLUGIN_DIR . 'includes/class-sb-order-sync.php';
	require_once SHOPBRIDGE_PLUGIN_DIR . 'includes/class-sb-inventory-sync.php';
	require_once SHOPBRIDGE_PLUGIN_DIR . 'includes/class-sb-webhook-listener.php';
	require_once SHOPBRIDGE_PLUGIN_DIR . 'includes/class-sb-cron.php';

	if ( is_admin() ) {
		require_once SHOPBRIDGE_PLUGIN_DIR . 'admin/class-sb-admin.php';
		new ShopBridge\Admin\SB_Admin();
	}

	new ShopBridge\SB_Product_Sync();
	new ShopBridge\SB_Checkout();
	new ShopBridge\SB_Order_Sync();
	new ShopBridge\SB_Inventory_Sync();
	new ShopBridge\SB_Webhook_Listener();
	new ShopBridge\SB_Cron();
}
// Priority 20 so this runs after WooCommerce's own 'plugins_loaded' init (default priority 10).
add_action( 'plugins_loaded', 'shopbridge_init', 20 );

function shopbridge_activate(): void {
	require_once SHOPBRIDGE_PLUGIN_DIR . 'includes/class-sb-cron.php';
	ShopBridge\SB_Cron::schedule_events();
}
register_activation_hook( __FILE__, 'shopbridge_activate' );

function shopbridge_deactivate(): void {
	require_once SHOPBRIDGE_PLUGIN_DIR . 'includes/class-sb-cron.php';
	ShopBridge\SB_Cron::clear_events();
}
register_deactivation_hook( __FILE__, 'shopbridge_deactivate' );
