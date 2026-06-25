import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { QueuePublisherService } from '../queue/queue-publisher.service';
import { verifyShopifyHmac } from './shopify-hmac.util';

/**
 * Topics we subscribe to (registered during Shopify OAuth install — see
 * ShopifyModule). Mirrors the brief's webhook list 1:1.
 */
const SUPPORTED_TOPICS = new Set([
  'orders/create',
  'orders/paid',
  'orders/fulfilled',
  'orders/cancelled',
  'refunds/create',
  'inventory_levels/update',
  'products/update',
]);

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger('WebhooksService');

  constructor(
    private prisma: PrismaService,
    private queue: QueuePublisherService,
  ) {}

  async handleShopifyWebhook(
    shopDomain: string,
    topic: string,
    webhookId: string,
    rawBody: Buffer,
    hmacHeader: string,
  ) {
    const shopifyStore = await this.prisma.shopifyStore.findUnique({
      where: { shopDomain },
      include: { store: true },
    });
    if (!shopifyStore) {
      // Don't leak whether a shop domain is known to us — but do log it,
      // since an unrecognized shop sending us webhooks is worth knowing about.
      this.logger.warn(`Webhook received for unknown shop domain: ${shopDomain}`);
      throw new NotFoundException();
    }

    if (!verifyShopifyHmac(rawBody, hmacHeader, shopifyStore.webhookSecret)) {
      this.logger.warn(`HMAC verification failed for shop=${shopDomain} topic=${topic}`);
      throw new ForbiddenException('Invalid webhook signature');
    }

    if (!SUPPORTED_TOPICS.has(topic)) {
      // 200 OK with no further action — returning an error here would
      // cause Shopify to retry a topic we were never going to process.
      this.logger.debug(`Ignoring unsupported topic: ${topic}`);
      return;
    }

    const payload = JSON.parse(rawBody.toString('utf8'));

    // ── Idempotency ────────────────────────────────────────────────
    // Shopify guarantees at-least-once delivery. We persist the event
    // keyed on (storeId, shopifyEventId) BEFORE doing any side effect;
    // a duplicate delivery becomes a no-op here rather than double-
    // processing a payment or double-decrementing inventory.
    const existing = await this.prisma.webhookEvent.findUnique({
      where: { storeId_shopifyEventId: { storeId: shopifyStore.storeId, shopifyEventId: webhookId } },
    });
    if (existing) {
      this.logger.debug(`Duplicate webhook ignored: ${webhookId}`);
      return;
    }

    const event = await this.prisma.webhookEvent.create({
      data: {
        storeId: shopifyStore.storeId,
        topic,
        shopifyEventId: webhookId,
        payload,
        status: 'RECEIVED',
      },
    });

    // Publish and return immediately — see ARCHITECTURE.md §2 for why
    // WooCommerce write-back must never happen synchronously in this
    // handler. The routing key lets each consumer subscribe to only the
    // topics it cares about (orders.* -> OrdersModule, inventory_levels.*
    // -> InventoryModule, products.* -> ProductSyncModule).
    await this.queue.publish(`shopify.${topic.replace('/', '.')}`, {
      webhookEventId: event.id,
      storeId: shopifyStore.storeId,
      topic,
      payload,
    });

    await this.prisma.webhookEvent.update({
      where: { id: event.id },
      data: { status: 'QUEUED' },
    });
  }
}
