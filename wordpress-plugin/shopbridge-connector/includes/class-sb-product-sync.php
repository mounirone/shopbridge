<?php
/**
 * Keeps the SaaS's Product/ProductVariant snapshot in sync with this
 * store's WooCommerce catalog — both reactively (on save) and via the
 * scheduled full sync (SB_Cron) as a safety net for anything a save
 * hook might miss (bulk edits, import plugins, etc.).
 *
 * @package ShopBridge
 */

namespace ShopBridge;

defined( 'ABSPATH' ) || exit;

class SB_Product_Sync {

	public function __construct() {
		add_action( 'woocommerce_update_product', array( $this, 'sync_single_product' ) );
		add_action( 'woocommerce_new_product', array( $this, 'sync_single_product' ) );
		add_action( 'shopbridge_scheduled_product_sync', array( $this, 'sync_all_products' ) );
	}

	public function sync_single_product( int $product_id ): void {
		if ( ! SB_Settings::is_connected() ) {
			return;
		}
		$product = wc_get_product( $product_id );
		if ( ! $product || $product->get_parent_id() ) {
			return; // variations sync as part of their parent, not individually
		}

		$client = new SB_Api_Client();
		$result = $client->post( '/products/sync', $this->build_product_payload( $product ) );

		if ( is_wp_error( $result ) && defined( 'WP_DEBUG' ) && WP_DEBUG ) {
			error_log( '[ShopBridge] product sync failed for product ' . $product_id . ': ' . $result->get_error_message() );
		}
	}

	/**
	 * Full-catalog sync, run on the daily cron schedule and available as
	 * a manual "Sync Now" button in the admin settings page. Batches in
	 * pages of 50 to avoid a single enormous request and to keep each
	 * HTTP call within the SaaS's request size / timeout budget.
	 */
	public function sync_all_products(): void {
		if ( ! SB_Settings::is_connected() ) {
			return;
		}

		$page    = 1;
		$client  = new SB_Api_Client();
		$synced  = 0;

		do {
			$products = wc_get_products(
				array(
					'status' => 'publish',
					'limit'  => 50,
					'page'   => $page,
					'parent' => 0, // top-level products only; variations are nested in the payload
				)
			);

			foreach ( $products as $product ) {
				$client->post( '/products/sync', $this->build_product_payload( $product ) );
				++$synced;
			}

			++$page;
		} while ( count( $products ) === 50 );

		update_option( 'shopbridge_last_product_sync', current_time( 'mysql' ) );
		update_option( 'shopbridge_last_product_sync_count', $synced );
	}

	private function build_product_payload( \WC_Product $product ): array {
		$payload = array(
			'id'            => $product->get_id(),
			'sku'           => $product->get_sku() ?: null,
			'name'          => $product->get_name(),
			'description'   => wp_strip_all_tags( $product->get_description() ),
			'priceCents'    => $this->to_cents( $product->get_price() ),
			'stockQuantity' => $product->managing_stock() ? $product->get_stock_quantity() : null,
			'imageUrl'      => wp_get_attachment_url( $product->get_image_id() ) ?: null,
			'status'        => $product->get_status(),
		);

		if ( $product->is_type( 'variable' ) ) {
			/** @var \WC_Product_Variable $product */
			$payload['variations'] = array_map(
				function ( int $variation_id ) {
					$variation = wc_get_product( $variation_id );
					return array(
						'id'            => $variation_id,
						'sku'           => $variation->get_sku() ?: null,
						'attributes'    => $variation->get_variation_attributes(),
						'priceCents'    => $this->to_cents( $variation->get_price() ),
						'stockQuantity' => $variation->managing_stock() ? $variation->get_stock_quantity() : null,
					);
				},
				$product->get_children()
			);
		}

		return $payload;
	}

	private function to_cents( $price ): ?int {
		return '' === $price ? null : (int) round( (float) $price * 100 );
	}
}
