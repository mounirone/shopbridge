import { Injectable, BadGatewayException } from '@nestjs/common';
import axios from 'axios';
import { decrypt } from '../common/utils/encryption.util';

/**
 * Thin Admin API client for inventory reads. Webhook payloads already
 * carry the new quantity for the simple case; this client exists for
 * the reconciliation path (dashboard's "Inventory" page stock-diff view)
 * where we need to look up a SKU's current Shopify quantity on demand.
 */
@Injectable()
export class ShopifyInventoryClient {
  async getVariantQuantityBySku(
    shopDomain: string,
    accessTokenEnc: string,
    encryptionKey: string,
    sku: string,
  ): Promise<number | null> {
    const accessToken = decrypt(accessTokenEnc, encryptionKey);
    const query = `
      query VariantBySku($query: String!) {
        productVariants(first: 1, query: $query) {
          edges { node { id sku inventoryQuantity } }
        }
      }
    `;

    let response;
    try {
      response = await axios.post(
        `https://${shopDomain}/admin/api/2025-01/graphql.json`,
        { query, variables: { query: `sku:${sku}` } },
        { headers: { 'X-Shopify-Access-Token': accessToken, 'Content-Type': 'application/json' }, timeout: 10000 },
      );
    } catch {
      throw new BadGatewayException('Could not reach Shopify Admin API while reading inventory');
    }

    const edge = response.data.data.productVariants.edges[0];
    return edge ? edge.node.inventoryQuantity : null;
  }

  /**
   * inventory_levels/update webhooks carry only `inventory_item_id`, not
   * a SKU or variant GID — Shopify treats inventory items as a separate
   * resource from variants. We resolve it once per event via the Admin
   * API so InventorySyncConsumer can match it against our ProductMapping
   * table (which is keyed on shopifyVariantId).
   */
  async resolveInventoryItem(
    shopDomain: string,
    accessTokenEnc: string,
    encryptionKey: string,
    inventoryItemId: number,
  ): Promise<{ variantId: string; sku: string | null } | null> {
    const accessToken = decrypt(accessTokenEnc, encryptionKey);
    const gid = `gid://shopify/InventoryItem/${inventoryItemId}`;
    const query = `
      query InventoryItem($id: ID!) {
        inventoryItem(id: $id) {
          sku
          variant { id }
        }
      }
    `;

    let response;
    try {
      response = await axios.post(
        `https://${shopDomain}/admin/api/2025-01/graphql.json`,
        { query, variables: { id: gid } },
        { headers: { 'X-Shopify-Access-Token': accessToken, 'Content-Type': 'application/json' }, timeout: 10000 },
      );
    } catch {
      throw new BadGatewayException('Could not reach Shopify Admin API while resolving inventory item');
    }

    const item = response.data.data.inventoryItem;
    if (!item?.variant) return null;
    return { variantId: item.variant.id, sku: item.sku ?? null };
  }
}
