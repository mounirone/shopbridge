<?php
/**
 * Wraps wp_remote_* calls to the ShopBridge SaaS API with the
 * X-ShopBridge-Api-Key header, consistent JSON handling, and WP_Error
 * normalization so callers don't each have to re-implement error checks.
 *
 * @package ShopBridge
 */

namespace ShopBridge;

defined( 'ABSPATH' ) || exit;

class SB_Api_Client {

	private const TIMEOUT_SECONDS = 15;

	/**
	 * @return array|\WP_Error Decoded JSON body on success, WP_Error on transport or non-2xx failure.
	 */
	public function post( string $path, array $body ) {
		return $this->request( 'POST', $path, $body );
	}

	public function get( string $path, array $query = array() ) {
		$path = $query ? $path . '?' . http_build_query( $query ) : $path;
		return $this->request( 'GET', $path, null );
	}

	private function request( string $method, string $path, ?array $body ) {
		if ( ! SB_Settings::is_connected() ) {
			return new \WP_Error( 'shopbridge_not_connected', __( 'ShopBridge is not connected. Add your API key in Settings.', 'shopbridge-connector' ) );
		}

		$url = SB_Settings::get_api_base_url() . '/v1' . $path;

		$args = array(
			'method'  => $method,
			'timeout' => self::TIMEOUT_SECONDS,
			'headers' => array(
				'Content-Type'           => 'application/json',
				'X-ShopBridge-Api-Key'   => SB_Settings::get_api_key(),
				'X-ShopBridge-Plugin-Version' => SHOPBRIDGE_VERSION,
			),
		);
		if ( null !== $body ) {
			$args['body'] = wp_json_encode( $body );
		}

		$response = wp_remote_request( $url, $args );

		if ( is_wp_error( $response ) ) {
			$this->log_error( $method, $path, $response->get_error_message() );
			return $response;
		}

		$status = wp_remote_retrieve_response_code( $response );
		$raw    = wp_remote_retrieve_body( $response );
		$decoded = json_decode( $raw, true );

		if ( $status < 200 || $status >= 300 ) {
			$message = $decoded['message'] ?? sprintf( 'ShopBridge API returned HTTP %d', $status );
			$this->log_error( $method, $path, $message );
			return new \WP_Error( 'shopbridge_api_error', $message, array( 'status' => $status ) );
		}

		// The API wraps successful responses in { "data": ... } — see TransformInterceptor in the backend.
		return $decoded['data'] ?? $decoded;
	}

	private function log_error( string $method, string $path, string $message ): void {
		if ( defined( 'WP_DEBUG' ) && WP_DEBUG ) {
			error_log( sprintf( '[ShopBridge] %s %s failed: %s', $method, $path, $message ) );
		}
	}
}
