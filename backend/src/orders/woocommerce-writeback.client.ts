import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { decrypt } from '../common/utils/encryption.util';

interface WooStoreCreds {
  siteUrl: string;
  consumerKeyEnc: string;
  consumerSecretEnc: string;
}

/**
 * Wraps the WooCommerce REST API (wp-json/wc/v3) for the write-back
 * direction: SaaS -> WooCommerce. Used by OrdersService after a Shopify
 * webhook has been processed, and by InventoryService for stock writes.
 *
 * WooCommerce REST auth uses HTTP Basic Auth with the consumer key/secret
 * as username/password over HTTPS (Woo's documented scheme for non-OAuth
 * server-to-server calls).
 */
@Injectable()
export class WooCommerceWritebackClient {
  private readonly logger = new Logger('WooWriteback');

  private client(creds: WooStoreCreds, encryptionKey: string) {
    const consumerKey = decrypt(creds.consumerKeyEnc, encryptionKey);
    const consumerSecret = decrypt(creds.consumerSecretEnc, encryptionKey);
    return axios.create({
      baseURL: `${creds.siteUrl.replace(/\/$/, '')}/wp-json/wc/v3`,
      auth: { username: consumerKey, password: consumerSecret },
      timeout: 10_000,
    });
  }

  async updateOrderStatus(
    creds: WooStoreCreds,
    encryptionKey: string,
    wooOrderId: number,
    status: 'pending' | 'processing' | 'completed' | 'cancelled' | 'refunded',
  ): Promise<void> {
    try {
      await this.client(creds, encryptionKey).put(`/orders/${wooOrderId}`, { status });
    } catch (err: any) {
      this.logger.error(`Failed to update Woo order ${wooOrderId} -> ${status}: ${err.message}`);
      throw err; // let the queue consumer's retry/DLQ policy handle it
    }
  }

  async addOrderNote(creds: WooStoreCreds, encryptionKey: string, wooOrderId: number, note: string): Promise<void> {
    await this.client(creds, encryptionKey).post(`/orders/${wooOrderId}/notes`, {
      note,
      customer_note: false,
    });
  }

  /** Used to stamp `_shopbridge_shopify_order_id` / `_shopbridge_shopify_order_name` for the plugin's admin order-list column. */
  async updateOrderMeta(
    creds: WooStoreCreds,
    encryptionKey: string,
    wooOrderId: number,
    metaData: { key: string; value: string }[],
  ): Promise<void> {
    await this.client(creds, encryptionKey).put(`/orders/${wooOrderId}`, { meta_data: metaData });
  }

  async updateStock(creds: WooStoreCreds, encryptionKey: string, wooProductId: number, quantity: number): Promise<void> {
    await this.client(creds, encryptionKey).put(`/products/${wooProductId}`, {
      manage_stock: true,
      stock_quantity: quantity,
    });
  }

  async updateVariationStock(
    creds: WooStoreCreds,
    encryptionKey: string,
    wooProductId: number,
    wooVariationId: number,
    quantity: number,
  ): Promise<void> {
    await this.client(creds, encryptionKey).put(`/products/${wooProductId}/variations/${wooVariationId}`, {
      manage_stock: true,
      stock_quantity: quantity,
    });
  }
}
