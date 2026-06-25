<?php
/**
 * Live inventory write-back (Shopify -> WooCommerce) happens entirely
 * server-side in InventorySyncConsumer, since Shopify is the source of
 * truth once a store is live. This class covers the plugin-side pieces:
 * an admin "Force Inventory Sync" action that asks the SaaS to
 * re-publish current stock levels, and registering stock as part of
 * the regular product payload so a brand-new mapping starts from a
 * correct baseline.
 *
 * @package ShopBridge
 */

namespace ShopBridge;

defined( 'ABSPATH' ) || exit;

class SB_Inventory_Sync {

	public function __construct() {
		add_action( 'admin_post_shopbridge_force_inventory_sync', array( $this, 'handle_force_sync' ) );
	}

	/**
	 * Triggered from the settings page's "Force Inventory Sync" button.
	 * Re-runs the full product sync (which carries current stock
	 * quantities), causing the SaaS to re-evaluate any UNMAPPED/CONFLICT
	 * mappings and refresh stock baselines for already-mapped products.
	 */
	public function handle_force_sync(): void {
		if ( ! current_user_can( 'manage_woocommerce' ) ) {
			wp_die( esc_html__( 'You do not have permission to do this.', 'shopbridge-connector' ) );
		}
		check_admin_referer( 'shopbridge_force_inventory_sync' );

		$product_sync = new SB_Product_Sync();
		$product_sync->sync_all_products();

		wp_safe_redirect(
			add_query_arg( 'shopbridge_synced', '1', admin_url( 'admin.php?page=shopbridge-settings' ) )
		);
		exit;
	}
}
