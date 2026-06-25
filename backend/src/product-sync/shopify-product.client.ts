import { Injectable, BadGatewayException } from '@nestjs/common';
import axios from 'axios';
import { decrypt } from '../common/utils/encryption.util';

export interface ShopifyVariantSummary {
  id: string; // gid://shopify/ProductVariant/...
  sku: string | null;
  productId: string; // gid://shopify/Product/...
  productTitle: string;
  price: string;
}

/** Admin API client used by ProductSyncService to enumerate variants for SKU matching. */
@Injectable()
export class ShopifyProductClient {
  async listVariants(shopDomain: string, accessTokenEnc: string, encryptionKey: string): Promise<ShopifyVariantSummary[]> {
    const accessToken = decrypt(accessTokenEnc, encryptionKey);
    const variants: ShopifyVariantSummary[] = [];
    let cursor: string | null = null;

    const query = `
      query Products($cursor: String) {
        products(first: 100, after: $cursor) {
          pageInfo { hasNextPage endCursor }
          edges {
            node {
              id
              title
              variants(first: 100) {
                edges { node { id sku price } }
              }
            }
          }
        }
      }
    `;

    do {
      let response;
      try {
        response = await axios.post(
          `https://${shopDomain}/admin/api/2025-01/graphql.json`,
          { query, variables: { cursor } },
          { headers: { 'X-Shopify-Access-Token': accessToken, 'Content-Type': 'application/json' }, timeout: 15000 },
        );
      } catch {
        throw new BadGatewayException('Could not reach Shopify Admin API while listing products');
      }

      const data = response.data.data.products;
      for (const edge of data.edges) {
        for (const vEdge of edge.node.variants.edges) {
          variants.push({
            id: vEdge.node.id,
            sku: vEdge.node.sku || null,
            productId: edge.node.id,
            productTitle: edge.node.title,
            price: vEdge.node.price,
          });
        }
      }
      cursor = data.pageInfo.hasNextPage ? data.pageInfo.endCursor : null;
    } while (cursor);

    return variants;
  }
}
