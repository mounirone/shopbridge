<?php
/**
 * @package ShopBridge
 * @var SB_Admin $this (in scope via render_settings_page's $this binding)
 */

use ShopBridge\SB_Settings;

defined( 'ABSPATH' ) || exit;

$is_connected = SB_Settings::is_connected();
?>
<div class="wrap shopbridge-settings">
	<h1><?php esc_html_e( 'ShopBridge', 'shopbridge-connector' ); ?></h1>
	<p class="description">
		<?php esc_html_e( 'Use WooCommerce as your storefront and Shopify Checkout as your payment engine.', 'shopbridge-connector' ); ?>
	</p>

	<?php settings_errors( 'shopbridge' ); ?>

	<?php if ( isset( $_GET['shopbridge_synced'] ) ) : ?>
		<div class="notice notice-success is-dismissible">
			<p><?php esc_html_e( 'Inventory sync triggered. This may take a few minutes for large catalogs.', 'shopbridge-connector' ); ?></p>
		</div>
	<?php endif; ?>

	<?php if ( $is_connected ) : ?>

		<div class="shopbridge-card">
			<h2><?php esc_html_e( 'Connection status', 'shopbridge-connector' ); ?></h2>
			<table class="form-table" role="presentation">
				<tr>
					<th><?php esc_html_e( 'Status', 'shopbridge-connector' ); ?></th>
					<td><span class="shopbridge-badge shopbridge-badge--connected"><?php esc_html_e( 'Connected', 'shopbridge-connector' ); ?></span></td>
				</tr>
				<tr>
					<th><?php esc_html_e( 'API base URL', 'shopbridge-connector' ); ?></th>
					<td><code><?php echo esc_html( SB_Settings::get_api_base_url() ); ?></code></td>
				</tr>
				<tr>
					<th><?php esc_html_e( 'Store ID', 'shopbridge-connector' ); ?></th>
					<td><code><?php echo esc_html( SB_Settings::get_store_id() ); ?></code></td>
				</tr>
				<tr>
					<th><?php esc_html_e( 'Last product sync', 'shopbridge-connector' ); ?></th>
					<td>
						<?php
						$last_sync = get_option( 'shopbridge_last_product_sync' );
						echo $last_sync ? esc_html( $last_sync ) : esc_html__( 'Never', 'shopbridge-connector' );
						$count = get_option( 'shopbridge_last_product_sync_count' );
						if ( $count ) {
							printf( ' (%d %s)', (int) $count, esc_html__( 'products', 'shopbridge-connector' ) );
						}
						?>
					</td>
				</tr>
			</table>

			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" style="display:inline-block;margin-right:8px;">
				<?php wp_nonce_field( 'shopbridge_force_inventory_sync' ); ?>
				<input type="hidden" name="action" value="shopbridge_force_inventory_sync" />
				<?php submit_button( __( 'Force Inventory & Product Sync', 'shopbridge-connector' ), 'secondary', 'submit', false ); ?>
			</form>

			<form method="post" style="display:inline-block;">
				<?php wp_nonce_field( 'shopbridge_disconnect' ); ?>
				<input type="hidden" name="shopbridge_action" value="disconnect" />
				<?php submit_button( __( 'Disconnect', 'shopbridge-connector' ), 'delete', 'submit', false ); ?>
			</form>
		</div>

	<?php else : ?>

		<div class="shopbridge-card">
			<h2><?php esc_html_e( 'Connect this store', 'shopbridge-connector' ); ?></h2>
			<p>
				<?php esc_html_e( 'Create a store in your ShopBridge dashboard, copy its API key, and paste it below.', 'shopbridge-connector' ); ?>
				<a href="https://app.shopbridge.io/dashboard/stores" target="_blank" rel="noopener noreferrer">
					<?php esc_html_e( 'Open ShopBridge dashboard →', 'shopbridge-connector' ); ?>
				</a>
			</p>

			<form method="post">
				<?php wp_nonce_field( 'shopbridge_connect' ); ?>
				<input type="hidden" name="shopbridge_action" value="connect" />

				<table class="form-table" role="presentation">
					<tr>
						<th><label for="shopbridge_api_base_url"><?php esc_html_e( 'API base URL', 'shopbridge-connector' ); ?></label></th>
						<td><input type="url" id="shopbridge_api_base_url" name="api_base_url" class="regular-text" value="https://api.shopbridge.io" required /></td>
					</tr>
					<tr>
						<th><label for="shopbridge_store_id"><?php esc_html_e( 'Store ID', 'shopbridge-connector' ); ?></label></th>
						<td><input type="text" id="shopbridge_store_id" name="store_id" class="regular-text" required /></td>
					</tr>
					<tr>
						<th><label for="shopbridge_api_key"><?php esc_html_e( 'API key', 'shopbridge-connector' ); ?></label></th>
						<td><input type="password" id="shopbridge_api_key" name="api_key" class="regular-text" autocomplete="off" required /></td>
					</tr>
					<tr>
						<th><label for="shopbridge_shop_domain"><?php esc_html_e( 'Shopify domain (optional)', 'shopbridge-connector' ); ?></label></th>
						<td>
							<input type="text" id="shopbridge_shop_domain" name="shop_domain" class="regular-text" placeholder="your-store.myshopify.com" />
							<p class="description"><?php esc_html_e( 'Only used to build "View in Shopify" links on orders.', 'shopbridge-connector' ); ?></p>
						</td>
					</tr>
				</table>

				<?php submit_button( __( 'Connect', 'shopbridge-connector' ) ); ?>
			</form>
		</div>

	<?php endif; ?>
</div>
