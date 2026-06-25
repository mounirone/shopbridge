<?php
/**
 * Registers the admin-facing "ShopBridge" settings page under
 * WooCommerce's menu, and handles the connect/disconnect form posts.
 *
 * @package ShopBridge
 */

namespace ShopBridge\Admin;

use ShopBridge\SB_Settings;
use ShopBridge\SB_Api_Client;

defined( 'ABSPATH' ) || exit;

class SB_Admin {

	public function __construct() {
		add_action( 'admin_menu', array( $this, 'register_menu' ) );
		add_action( 'admin_init', array( $this, 'handle_form_submission' ) );
		add_action( 'admin_enqueue_scripts', array( $this, 'enqueue_assets' ) );
	}

	public function register_menu(): void {
		add_submenu_page(
			'woocommerce',
			__( 'ShopBridge', 'shopbridge-connector' ),
			__( 'ShopBridge', 'shopbridge-connector' ),
			'manage_woocommerce',
			'shopbridge-settings',
			array( $this, 'render_settings_page' )
		);
	}

	public function enqueue_assets( string $hook ): void {
		if ( 'woocommerce_page_shopbridge-settings' !== $hook ) {
			return;
		}
		wp_enqueue_style( 'shopbridge-admin', SHOPBRIDGE_PLUGIN_URL . 'assets/css/admin.css', array(), SHOPBRIDGE_VERSION );
		wp_enqueue_script( 'shopbridge-admin', SHOPBRIDGE_PLUGIN_URL . 'assets/js/admin.js', array( 'jquery' ), SHOPBRIDGE_VERSION, true );
	}

	public function handle_form_submission(): void {
		if ( ! isset( $_POST['shopbridge_action'] ) || ! current_user_can( 'manage_woocommerce' ) ) {
			return;
		}

		if ( 'connect' === $_POST['shopbridge_action'] ) {
			check_admin_referer( 'shopbridge_connect' );

			SB_Settings::save(
				esc_url_raw( wp_unslash( $_POST['api_base_url'] ?? '' ) ),
				sanitize_text_field( wp_unslash( $_POST['api_key'] ?? '' ) ),
				sanitize_text_field( wp_unslash( $_POST['store_id'] ?? '' ) ),
				sanitize_text_field( wp_unslash( $_POST['shop_domain'] ?? '' ) )
			);

			// Verify the credentials actually work before declaring success.
			$client = new SB_Api_Client();
			$result = $client->get( '/merchant/me' );

			if ( is_wp_error( $result ) ) {
				SB_Settings::disconnect();
				add_settings_error( 'shopbridge', 'connect_failed', $result->get_error_message(), 'error' );
			} else {
				add_settings_error( 'shopbridge', 'connect_success', __( 'Connected to ShopBridge successfully.', 'shopbridge-connector' ), 'success' );
			}
		} elseif ( 'disconnect' === $_POST['shopbridge_action'] ) {
			check_admin_referer( 'shopbridge_disconnect' );
			SB_Settings::disconnect();
			add_settings_error( 'shopbridge', 'disconnected', __( 'ShopBridge has been disconnected.', 'shopbridge-connector' ), 'success' );
		}
	}

	public function render_settings_page(): void {
		require SHOPBRIDGE_PLUGIN_DIR . 'admin/views/settings-page.php';
	}
}
