import { Injectable, BadGatewayException } from '@nestjs/common';
import axios from 'axios';

const API_VERSION = '2025-01';

/** Topics this app subscribes to — mirrors the brief's webhook list and SUPPORTED_TOPICS in WebhooksService. */
const WEBHOOK_TOPICS = [
  'orders/create',
  'orders/paid',
  'orders/fulfilled',
  'orders/cancelled',
  'refunds/create',
  'inventory_levels/update',
  'products/update',
];

@Injectable()
export class ShopifyOAuthClient {
  /** Exchanges the OAuth `code` for a permanent Admin API access token. */
  async exchangeCodeForToken(shopDomain: string, code: string): Promise<string> {
    try {
      const res = await axios.post(`https://${shopDomain}/admin/oauth/access_token`, {
        client_id: process.env.SHOPIFY_API_KEY,
        client_secret: process.env.SHOPIFY_API_SECRET,
        code,
      });
      return res.data.access_token;
    } catch {
      throw new BadGatewayException('Failed to exchange Shopify OAuth code for an access token');
    }
  }

  /**
   * Storefront API tokens are a separate credential from the Admin API
   * token — the Cart API used by CheckoutModule's ShopifyCartClient
   * requires one. Created once at install time via the Admin API's
   * StorefrontAccessToken resource.
   */
  async createStorefrontToken(shopDomain: string, accessToken: string): Promise<string> {
    try {
      const res = await axios.post(
        `https://${shopDomain}/admin/api/${API_VERSION}/storefront_access_tokens.json`,
        { storefront_access_token: { title: 'ShopBridge Checkout' } },
        { headers: { 'X-Shopify-Access-Token': accessToken } },
      );
      return res.data.storefront_access_token.access_token;
    } catch {
      throw new BadGatewayException('Failed to create a Shopify Storefront API token');
    }
  }

  /**
   * Registers REST webhook subscriptions for every topic this app cares
   * about, pointed at our single /v1/webhooks/shopify endpoint (topic
   * arrives in the X-Shopify-Topic header, so one endpoint suffices).
   * Idempotent: re-running on reinstall just 422s on duplicates, which
   * we swallow.
   */
  async registerWebhooks(shopDomain: string, accessToken: string, callbackUrl: string): Promise<void> {
    for (const topic of WEBHOOK_TOPICS) {
      try {
        await axios.post(
          `https://${shopDomain}/admin/api/${API_VERSION}/webhooks.json`,
          { webhook: { topic, address: callbackUrl, format: 'json' } },
          { headers: { 'X-Shopify-Access-Token': accessToken } },
        );
      } catch (err: any) {
        if (err.response?.status !== 422) {
          throw new BadGatewayException(`Failed to register Shopify webhook for topic "${topic}"`);
        }
        // 422 = already registered for this address+topic; not an error on reinstall.
      }
    }
  }
}
