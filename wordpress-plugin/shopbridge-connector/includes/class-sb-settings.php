<?php
/**
 * Thin wrapper around get_option/update_option so every other class
 * reads settings through one place instead of scattering option-name
 * strings across the codebase.
 *
 * @package ShopBridge
 */

namespace ShopBridge;

defined( 'ABSPATH' ) || exit;

class SB_Settings {

	const OPTION_API_BASE_URL = 'shopbridge_api_base_url';
	const OPTION_API_KEY      = 'shopbridge_api_key';      // X-ShopBridge-Api-Key — issued by the dashboard, stored as-is (this is OUR credential, not a Woo REST key)
	const OPTION_STORE_ID     = 'shopbridge_store_id';
	const OPTION_SHOP_DOMAIN  = 'shopbridge_shop_domain';   // optional, cosmetic only — powers the "View in Shopify" admin link
	const OPTION_LAST_NOTICE  = 'shopbridge_last_notice';   // admin-notice payload pushed from the SaaS, see SB_Webhook_Listener

	public static function get_api_base_url(): string {
		return rtrim( (string) get_option( self::OPTION_API_BASE_URL, 'https://api.shopbridge.io' ), '/' );
	}

	public static function get_api_key(): string {
		return (string) get_option( self::OPTION_API_KEY, '' );
	}

	public static function get_store_id(): string {
		return (string) get_option( self::OPTION_STORE_ID, '' );
	}

	public static function get_shop_domain(): string {
		return (string) get_option( self::OPTION_SHOP_DOMAIN, '' );
	}

	public static function is_connected(): bool {
		return '' !== self::get_api_key();
	}

	public static function save( string $api_base_url, string $api_key, string $store_id, string $shop_domain = '' ): void {
		update_option( self::OPTION_API_BASE_URL, untrailingslashit( $api_base_url ) );
		update_option( self::OPTION_API_KEY, $api_key );
		update_option( self::OPTION_STORE_ID, $store_id );
		update_option( self::OPTION_SHOP_DOMAIN, $shop_domain );
	}

	public static function disconnect(): void {
		delete_option( self::OPTION_API_KEY );
		delete_option( self::OPTION_STORE_ID );
	}
}
