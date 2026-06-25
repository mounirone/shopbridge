<?php
/**
 * Registers and clears the plugin's WP-Cron schedules. Two jobs:
 *  - shopbridge_scheduled_product_sync (daily): full catalog re-sync,
 *    a safety net behind the on-save sync hooks in SB_Product_Sync.
 *  - shopbridge_scheduled_heartbeat (hourly): lets the SaaS dashboard
 *    show "last seen" health for this store independent of order/
 *    product activity (see WooCommerceService::heartbeat in the backend).
 *
 * @package ShopBridge
 */

namespace ShopBridge;

defined( 'ABSPATH' ) || exit;

class SB_Cron {

	public function __construct() {
		add_action( 'shopbridge_scheduled_heartbeat', array( $this, 'send_heartbeat' ) );
	}

	public static function schedule_events(): void {
		if ( ! wp_next_scheduled( 'shopbridge_scheduled_product_sync' ) ) {
			wp_schedule_event( time() + DAY_IN_SECONDS, 'daily', 'shopbridge_scheduled_product_sync' );
		}
		if ( ! wp_next_scheduled( 'shopbridge_scheduled_heartbeat' ) ) {
			wp_schedule_event( time() + HOUR_IN_SECONDS, 'hourly', 'shopbridge_scheduled_heartbeat' );
		}
	}

	public static function clear_events(): void {
		wp_clear_scheduled_hook( 'shopbridge_scheduled_product_sync' );
		wp_clear_scheduled_hook( 'shopbridge_scheduled_heartbeat' );
	}

	public function send_heartbeat(): void {
		if ( ! SB_Settings::is_connected() ) {
			return;
		}
		global $wp_version, $woocommerce;

		$client = new SB_Api_Client();
		$client->post(
			'/woocommerce/heartbeat',
			array(
				'wooVersion'    => $woocommerce ? $woocommerce->version : null,
				'wpVersion'     => $wp_version,
				'pluginVersion' => SHOPBRIDGE_VERSION,
			)
		);
	}
}
