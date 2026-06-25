<?php
/**
 * Order status itself is written back by the SaaS directly via the
 * WooCommerce REST API (see OrderSyncConsumer in the backend) — this
 * class is purely presentational: it surfaces the Shopify order link
 * and ShopBridge order id that the write-back stamps onto order meta,
 * so a store admin looking at a Woo order can jump straight to the
 * matching Shopify order.
 *
 * @package ShopBridge
 */

namespace ShopBridge;

defined( 'ABSPATH' ) || exit;

class SB_Order_Sync {

	public function __construct() {
		add_action( 'add_meta_boxes', array( $this, 'register_meta_box' ) );
		add_filter( 'manage_edit-shop_order_columns', array( $this, 'add_order_column' ) );
		add_action( 'manage_shop_order_posts_custom_column', array( $this, 'render_order_column' ), 10, 2 );

		// HPOS (High-Performance Order Storage) equivalents of the two hooks above.
		add_filter( 'manage_woocommerce_page_wc-orders_columns', array( $this, 'add_order_column' ) );
		add_action( 'manage_woocommerce_page_wc-orders_custom_column', array( $this, 'render_order_column' ), 10, 2 );
	}

	public function register_meta_box(): void {
		add_meta_box(
			'shopbridge-order-info',
			__( 'ShopBridge', 'shopbridge-connector' ),
			array( $this, 'render_meta_box' ),
			wc_get_page_screen_id( 'shop-order' ),
			'side',
			'default'
		);
	}

	public function render_meta_box( $post_or_order ): void {
		$order = $post_or_order instanceof \WC_Order ? $post_or_order : wc_get_order( $post_or_order->ID );
		if ( ! $order ) {
			return;
		}

		$shopify_order_id   = $order->get_meta( '_shopbridge_shopify_order_id' );
		$shopify_order_name = $order->get_meta( '_shopbridge_shopify_order_name' );
		$shopbridge_id      = $order->get_meta( '_shopbridge_order_id' );

		if ( ! $shopbridge_id ) {
			esc_html_e( 'This order was not placed through ShopBridge.', 'shopbridge-connector' );
			return;
		}

		echo '<p>';
		if ( $shopify_order_name ) {
			printf(
				/* translators: %s: Shopify order name, e.g. #1001 */
				esc_html__( 'Shopify order: %s', 'shopbridge-connector' ),
				'<strong>' . esc_html( $shopify_order_name ) . '</strong>'
			);
		} else {
			esc_html_e( 'Awaiting payment confirmation from Shopify.', 'shopbridge-connector' );
		}
		echo '</p>';

		if ( $shopify_order_id ) {
			$shop_domain = SB_Settings::get_shop_domain();
			if ( $shop_domain ) {
				printf(
					'<p><a href="https://%1$s/admin/orders/%2$s" target="_blank" rel="noopener noreferrer">%3$s</a></p>',
					esc_attr( $shop_domain ),
					esc_attr( $shopify_order_id ),
					esc_html__( 'View in Shopify →', 'shopbridge-connector' )
				);
			}
		}
	}

	public function add_order_column( array $columns ): array {
		$new = array();
		foreach ( $columns as $key => $label ) {
			$new[ $key ] = $label;
			if ( 'order_status' === $key ) {
				$new['shopbridge'] = __( 'ShopBridge', 'shopbridge-connector' );
			}
		}
		return $new;
	}

	public function render_order_column( string $column, $order_or_post_id ): void {
		if ( 'shopbridge' !== $column ) {
			return;
		}
		$order = is_a( $order_or_post_id, 'WC_Order' ) ? $order_or_post_id : wc_get_order( $order_or_post_id );
		if ( ! $order ) {
			return;
		}
		$name = $order->get_meta( '_shopbridge_shopify_order_name' );
		echo $name ? esc_html( $name ) : '—';
	}
}
