<?php
/**
 * The core checkout handoff. Implemented as a WC_Payment_Gateway (rather
 * than hooking woocommerce_checkout_order_processed directly) because
 * that's WooCommerce's supported extension point for "redirect the
 * customer to an external page to actually pay" — it integrates with
 * order-status transitions, checkout validation, and the block-based
 * checkout the same way Stripe/PayPal's gateways do.
 *
 * @package ShopBridge
 */

namespace ShopBridge;

defined( 'ABSPATH' ) || exit;

class SB_Checkout {

	public function __construct() {
		add_filter( 'woocommerce_payment_gateways', array( $this, 'register_gateway' ) );
	}

	public function register_gateway( array $gateways ): array {
		$gateways[] = SB_Checkout_Gateway::class;
		return $gateways;
	}
}

class SB_Checkout_Gateway extends \WC_Payment_Gateway {

	public function __construct() {
		$this->id                 = 'shopbridge';
		$this->icon               = SHOPBRIDGE_PLUGIN_URL . 'assets/img/shopify-mark.svg';
		$this->has_fields         = false;
		$this->method_title       = __( 'ShopBridge (Shopify Checkout)', 'shopbridge-connector' );
		$this->method_description = __( 'Sends the customer to a secure Shopify-hosted checkout to complete payment.', 'shopbridge-connector' );

		$this->init_form_fields();
		$this->init_settings();

		$this->title       = $this->get_option( 'title', __( 'Secure Checkout', 'shopbridge-connector' ) );
		$this->description = $this->get_option( 'description', __( 'You will be redirected to complete payment securely.', 'shopbridge-connector' ) );
		$this->enabled      = SB_Settings::is_connected() ? 'yes' : 'no'; // can't accept orders if not connected, regardless of saved setting

		add_action( 'woocommerce_update_options_payment_gateways_' . $this->id, array( $this, 'process_admin_options' ) );
	}

	public function init_form_fields(): void {
		$this->form_fields = array(
			'enabled'     => array(
				'title'   => __( 'Enable/Disable', 'shopbridge-connector' ),
				'type'    => 'checkbox',
				'label'   => __( 'Enable ShopBridge Checkout', 'shopbridge-connector' ),
				'default' => 'yes',
			),
			'title'       => array(
				'title'       => __( 'Title', 'shopbridge-connector' ),
				'type'        => 'text',
				'description' => __( 'Payment method title shown to the customer at checkout.', 'shopbridge-connector' ),
				'default'     => __( 'Secure Checkout', 'shopbridge-connector' ),
			),
			'description' => array(
				'title'   => __( 'Description', 'shopbridge-connector' ),
				'type'    => 'textarea',
				'default' => __( 'You will be redirected to complete payment securely.', 'shopbridge-connector' ),
			),
		);
	}

	/**
	 * Called by WooCommerce once the order object exists (status
	 * `pending`). We build the ShopBridge checkout payload from the
	 * order, call the SaaS API, and either redirect the customer to the
	 * returned Shopify checkout URL or fail the order back to "Pay" with
	 * a clear error (e.g. an unmapped product).
	 */
	public function process_payment( $order_id ) {
		$order = wc_get_order( $order_id );
		if ( ! $order ) {
			wc_add_notice( __( 'Could not load this order — please try again.', 'shopbridge-connector' ), 'error' );
			return array( 'result' => 'failure' );
		}

		$client  = new SB_Api_Client();
		$payload = $this->build_checkout_payload( $order );

		$result = $client->post( '/checkout/create', $payload );

		if ( is_wp_error( $result ) ) {
			wc_add_notice(
				sprintf(
					/* translators: %s: error message from the ShopBridge API */
					__( 'Checkout could not be started: %s', 'shopbridge-connector' ),
					$result->get_error_message()
				),
				'error'
			);
			$order->update_status( 'failed', __( 'ShopBridge checkout creation failed.', 'shopbridge-connector' ) );
			return array( 'result' => 'failure' );
		}

		// Mark the local Woo order as the draft side of this transaction.
		// It will be moved to processing/completed by the SaaS's
		// WooCommerce write-back once Shopify confirms payment — see
		// OrderSyncConsumer in the backend.
		$order->update_status( 'on-hold', __( 'Awaiting payment via Shopify Checkout.', 'shopbridge-connector' ) );
		$order->update_meta_data( '_shopbridge_order_id', sanitize_text_field( $result['shopbridgeOrderId'] ?? '' ) );
		$order->save();

		wc_empty_cart();

		return array(
			'result'   => 'success',
			'redirect' => esc_url_raw( $result['checkoutUrl'] ),
		);
	}

	private function build_checkout_payload( \WC_Order $order ): array {
		$line_items = array();
		foreach ( $order->get_items() as $item ) {
			/** @var \WC_Order_Item_Product $item */
			$product = $item->get_product();
			if ( ! $product ) {
				continue;
			}
			$line_items[] = array(
				'wooProductId'   => $product->get_parent_id() ?: $product->get_id(),
				'wooVariationId' => $product->get_parent_id() ? $product->get_id() : null,
				'sku'            => $product->get_sku() ?: null,
				'quantity'       => $item->get_quantity(),
			);
		}

		return array(
			'externalOrderId' => $order->get_id(),
			'currency'        => $order->get_currency(),
			'lineItems'       => $line_items,
			'customer'        => array(
				'email'     => $order->get_billing_email() ?: null,
				'firstName' => $order->get_billing_first_name() ?: null,
				'lastName'  => $order->get_billing_last_name() ?: null,
			),
			'shippingAddress' => array(
				'address1' => $order->get_shipping_address_1() ?: null,
				'address2' => $order->get_shipping_address_2() ?: null,
				'city'     => $order->get_shipping_city() ?: null,
				'province' => $order->get_shipping_state() ?: null,
				'zip'      => $order->get_shipping_postcode() ?: null,
				'country'  => $order->get_shipping_country() ?: null,
			),
			'discounts'       => array_map(
				static fn( string $code ) => array( 'code' => $code ),
				$order->get_coupon_codes()
			),
			'returnUrl'       => $order->get_checkout_order_received_url(),
		);
	}
}
