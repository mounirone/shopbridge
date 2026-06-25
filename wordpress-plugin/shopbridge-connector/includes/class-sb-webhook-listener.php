<?php
/**
 * Registers a small REST endpoint the ShopBridge SaaS can call to push
 * an admin notice into this site — e.g. "your subscription is past
 * due" or "3 products need manual mapping". Authenticated with an HMAC
 * over the raw request body, signed with this store's ShopBridge API
 * key (the same credential used outbound), so it can't be spoofed by a
 * third party who doesn't know that key.
 *
 * @package ShopBridge
 */

namespace ShopBridge;

defined( 'ABSPATH' ) || exit;

class SB_Webhook_Listener {

	public function __construct() {
		add_action( 'rest_api_init', array( $this, 'register_routes' ) );
		add_action( 'admin_notices', array( $this, 'render_pending_notice' ) );
	}

	public function register_routes(): void {
		register_rest_route(
			'shopbridge/v1',
			'/notify',
			array(
				'methods'             => 'POST',
				'callback'            => array( $this, 'handle_notify' ),
				'permission_callback' => array( $this, 'verify_signature' ),
			)
		);
	}

	public function verify_signature( \WP_REST_Request $request ): bool {
		if ( ! SB_Settings::is_connected() ) {
			return false;
		}

		$signature = $request->get_header( 'x-shopbridge-signature' );
		if ( ! $signature ) {
			return false;
		}

		$expected = hash_hmac( 'sha256', $request->get_body(), SB_Settings::get_api_key() );
		return hash_equals( $expected, $signature );
	}

	public function handle_notify( \WP_REST_Request $request ): \WP_REST_Response {
		$payload = $request->get_json_params();

		update_option(
			SB_Settings::OPTION_LAST_NOTICE,
			array(
				'type'     => sanitize_text_field( $payload['type'] ?? 'info' ),
				'message'  => sanitize_text_field( $payload['message'] ?? '' ),
				'severity' => in_array( $payload['severity'] ?? 'info', array( 'info', 'warning', 'error' ), true )
					? $payload['severity']
					: 'info',
			)
		);

		return new \WP_REST_Response( array( 'received' => true ), 200 );
	}

	public function render_pending_notice(): void {
		$notice = get_option( SB_Settings::OPTION_LAST_NOTICE );
		if ( empty( $notice['message'] ) ) {
			return;
		}

		$css_class = 'error' === $notice['severity'] ? 'notice-error' : ( 'warning' === $notice['severity'] ? 'notice-warning' : 'notice-info' );

		printf(
			'<div class="notice %1$s is-dismissible"><p><strong>ShopBridge:</strong> %2$s</p></div>',
			esc_attr( $css_class ),
			esc_html( $notice['message'] )
		);
	}
}
