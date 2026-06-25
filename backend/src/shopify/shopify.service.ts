import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { encrypt } from '../common/utils/encryption.util';
import { ShopifyOAuthClient } from './shopify-oauth.client';
import { isValidShopDomain, verifyShopifyOAuthHmac } from './shopify-oauth.util';

const SCOPES = 'read_products,write_products,read_orders,write_orders,read_inventory,write_inventory,unauthenticated_write_checkouts';

@Injectable()
export class ShopifyService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private config: ConfigService,
    private oauthClient: ShopifyOAuthClient,
  ) {}

  /**
   * Step 1 of the install flow: the dashboard calls this to get the
   * Shopify authorize URL to redirect the merchant to. `state` is a
   * short-lived signed JWT carrying storeId+merchantId so the callback
   * can verify the redirect wasn't forged and knows which Store row to
   * attach the install to — Shopify just echoes `state` back verbatim.
   */
  async buildAuthorizeUrl(merchantId: string, storeId: string, shopDomain: string): Promise<string> {
    if (!isValidShopDomain(shopDomain)) {
      throw new BadRequestException('shopDomain must look like your-store.myshopify.com');
    }
    const store = await this.prisma.store.findFirst({ where: { id: storeId, merchantId } });
    if (!store) throw new NotFoundException('Store not found');

    const state = this.jwt.sign(
      { merchantId, storeId, shopDomain },
      { secret: this.config.get('SHOPIFY_OAUTH_STATE_SECRET'), expiresIn: '10m' },
    );

    const redirectUri = `${this.config.get('API_BASE_URL')}/v1/shopify/callback`;
    const params = new URLSearchParams({
      client_id: this.config.get('SHOPIFY_API_KEY')!,
      scope: SCOPES,
      redirect_uri: redirectUri,
      state,
    });

    return `https://${shopDomain}/admin/oauth/authorize?${params.toString()}`;
  }

  /**
   * Step 2: Shopify redirects the merchant's browser here with `code`,
   * `shop`, `hmac`, and our `state` echoed back. Verifies both the HMAC
   * and the state JWT before exchanging the code for tokens, then
   * registers webhook subscriptions and persists the ShopifyStore row.
   */
  async handleCallback(query: Record<string, string>) {
    const { shop, code, state } = query;
    if (!shop || !code || !state) {
      throw new BadRequestException('Missing required OAuth callback parameters');
    }
    if (!isValidShopDomain(shop)) {
      throw new BadRequestException('Invalid shop domain');
    }
    if (!verifyShopifyOAuthHmac(query, this.config.get('SHOPIFY_API_SECRET')!)) {
      throw new ForbiddenException('Invalid OAuth HMAC signature');
    }

    let statePayload: { merchantId: string; storeId: string; shopDomain: string };
    try {
      statePayload = this.jwt.verify(state, { secret: this.config.get('SHOPIFY_OAUTH_STATE_SECRET') });
    } catch {
      throw new ForbiddenException('OAuth state is invalid or expired — please retry connecting Shopify');
    }
    if (statePayload.shopDomain !== shop) {
      throw new ForbiddenException('Shop domain mismatch between authorize request and callback');
    }

    const accessToken = await this.oauthClient.exchangeCodeForToken(shop, code);
    const storefrontToken = await this.oauthClient.createStorefrontToken(shop, accessToken);

    const callbackUrl = `${this.config.get('API_BASE_URL')}/v1/webhooks/shopify`;
    await this.oauthClient.registerWebhooks(shop, accessToken, callbackUrl);

    const encryptionKey = this.config.get('ENCRYPTION_KEY')!;

    // NOTE: Shopify signs webhook payloads with the app's single
    // client secret, not a per-shop secret — `webhookSecret` is stored
    // per-row for schema simplicity/forward-compat (e.g. multiple
    // Shopify apps in the future) but is presently the same value for
    // every store in this deployment.
    const shopifyStore = await this.prisma.shopifyStore.upsert({
      where: { storeId: statePayload.storeId },
      create: {
        storeId: statePayload.storeId,
        shopDomain: shop,
        accessTokenEnc: encrypt(accessToken, encryptionKey),
        storefrontTokenEnc: encrypt(storefrontToken, encryptionKey),
        webhookSecret: this.config.get('SHOPIFY_API_SECRET')!,
        scopes: SCOPES.split(','),
      },
      update: {
        shopDomain: shop,
        accessTokenEnc: encrypt(accessToken, encryptionKey),
        storefrontTokenEnc: encrypt(storefrontToken, encryptionKey),
        scopes: SCOPES.split(','),
        uninstalledAt: null,
      },
    });

    await this.prisma.store.update({ where: { id: statePayload.storeId }, data: { status: 'ACTIVE' } });
    await this.prisma.auditLog.create({
      data: {
        merchantId: statePayload.merchantId,
        storeId: statePayload.storeId,
        action: 'shopify.connected',
        metadata: { shopDomain: shop },
      },
    });

    return shopifyStore;
  }

  /** `app/uninstalled` should call this — wired in WebhooksModule's topic list in a fuller build. */
  async markUninstalled(shopDomain: string) {
    return this.prisma.shopifyStore.update({
      where: { shopDomain },
      data: { uninstalledAt: new Date() },
    });
  }
}
