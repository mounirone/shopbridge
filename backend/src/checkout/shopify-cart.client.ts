import { Injectable, BadGatewayException } from '@nestjs/common';
import axios from 'axios';
import { decrypt } from '../common/utils/encryption.util';

interface CartLine {
  shopifyVariantId: string; // gid://shopify/ProductVariant/...
  quantity: number;
}

interface CartCreateResult {
  cartId: string;
  checkoutUrl: string;
}

/**
 * Thin client around the Shopify Storefront API's Cart mutations. We use
 * the Storefront API (not the Admin API) for cart creation because it's
 * the supported path to a customer-facing, Shopify-hosted checkout URL —
 * the Admin API's Draft Order flow is reserved for merchant-initiated /
 * custom-priced orders (see docs/shopify-integration-flow.md).
 */
@Injectable()
export class ShopifyCartClient {
  async createCart(
    shopDomain: string,
    storefrontTokenEnc: string,
    encryptionKey: string,
    lines: CartLine[],
    wooOrderId: number,
    buyerEmail?: string,
    discountCodes?: string[],
  ): Promise<CartCreateResult> {
    const storefrontToken = decrypt(storefrontTokenEnc, encryptionKey);

    const mutation = `
      mutation cartCreate($input: CartInput!) {
        cartCreate(input: $input) {
          cart { id checkoutUrl }
          userErrors { field message }
        }
      }
    `;

    const variables = {
      input: {
        lines: lines.map((l) => ({ merchandiseId: l.shopifyVariantId, quantity: l.quantity })),
        buyerIdentity: buyerEmail ? { email: buyerEmail } : undefined,
        discountCodes,
        // Cart attributes carry through to the resulting Order's
        // note_attributes once checkout completes — this is how
        // OrderSyncConsumer maps a Shopify order webhook back to the
        // WooCommerce order it originated from (see order-sync.consumer.ts).
        attributes: [{ key: 'woo_order_id', value: String(wooOrderId) }],
      },
    };

    let response;
    try {
      response = await axios.post(
        `https://${shopDomain}/api/2025-01/graphql.json`,
        { query: mutation, variables },
        {
          headers: {
            'X-Shopify-Storefront-Access-Token': storefrontToken,
            'Content-Type': 'application/json',
          },
          timeout: 8000,
        },
      );
    } catch (err) {
      throw new BadGatewayException('Could not reach Shopify Storefront API');
    }

    const result = response.data?.data?.cartCreate;
    const userErrors = result?.userErrors ?? [];
    if (userErrors.length > 0) {
      throw new BadGatewayException(
        `Shopify rejected cart creation: ${userErrors.map((e: any) => e.message).join('; ')}`,
      );
    }

    return { cartId: result.cart.id, checkoutUrl: result.cart.checkoutUrl };
  }
}
