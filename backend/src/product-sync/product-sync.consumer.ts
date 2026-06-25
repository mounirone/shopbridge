import { Injectable, Logger } from '@nestjs/common';
import * as amqp from 'amqplib';
import { PrismaService } from '../prisma/prisma.service';
import { ProductSyncService } from './product-sync.service';
import { EXCHANGE_NAME } from '../queue/queue-publisher.service';

const QUEUE_NAME = 'products.sync';
const BINDING_PATTERN = 'shopify.products.*'; // currently just products/update, kept as a wildcard for future topics
const MAX_ATTEMPTS = 5;

/**
 * Re-runs SKU auto-mapping whenever a Shopify product changes — most
 * commonly a price or SKU edit made directly in Shopify admin. Without
 * this, a merchant who edits a SKU in Shopify would silently break an
 * existing mapping until their next manual "Sync Products" click.
 *
 * Unlike OrderSyncConsumer, this consumer doesn't write back to
 * WooCommerce; it only refreshes our own mapping table, so a dropped
 * event is low-stakes (the next Woo-side product sync will re-trigger
 * autoMapBySku() anyway). Still routed through the same DLQ pattern for
 * consistency and observability in the Logs page.
 */
@Injectable()
export class ProductSyncConsumer {
  private readonly logger = new Logger('ProductSyncConsumer');

  constructor(
    private prisma: PrismaService,
    private productSync: ProductSyncService,
  ) {}

  async start(connection: amqp.Connection) {
    const channel = await connection.createChannel();
    await channel.assertExchange(EXCHANGE_NAME, 'topic', { durable: true });

    await channel.assertQueue(QUEUE_NAME, {
      durable: true,
      deadLetterExchange: `${EXCHANGE_NAME}.dlx`,
      deadLetterRoutingKey: QUEUE_NAME,
    });
    await channel.bindQueue(QUEUE_NAME, EXCHANGE_NAME, BINDING_PATTERN);
    await channel.prefetch(10);

    channel.consume(QUEUE_NAME, async (msg) => {
      if (!msg) return;
      try {
        await this.handle(JSON.parse(msg.content.toString('utf8')));
        channel.ack(msg);
      } catch (err: any) {
        const attempts = (msg.properties.headers?.['x-attempts'] ?? 0) + 1;
        this.logger.error(`product-sync attempt ${attempts} failed: ${err.message}`);
        if (attempts >= MAX_ATTEMPTS) {
          channel.nack(msg, false, false);
        } else {
          channel.nack(msg, false, true);
        }
      }
    });

    this.logger.log(`ProductSyncConsumer listening on "${QUEUE_NAME}"`);
  }

  private async handle(event: { storeId: string; topic: string; payload: any }) {
    const { storeId, topic, payload } = event;
    if (topic !== 'products/update') return;

    // Shopify's products/update payload gives us SKUs directly; find any
    // local Product whose SKU (or a variant's SKU) appears in this payload
    // and re-run auto-mapping for it rather than trying to diff the
    // Shopify payload in detail — our source of truth for "what a Woo
    // product looks like" stays the Woo-side sync.
    const skus: string[] = (payload.variants ?? [])
      .map((v: any) => v.sku)
      .filter((sku: string | null) => !!sku);
    if (skus.length === 0) return;

    const affected = await this.prisma.product.findMany({
      where: {
        storeId,
        OR: [{ sku: { in: skus } }, { variants: { some: { sku: { in: skus } } } }],
      },
      select: { id: true },
    });

    for (const product of affected) {
      await this.productSync.autoMapBySku(storeId, product.id);
    }

    this.logger.debug(`Re-mapped ${affected.length} product(s) for storeId=${storeId} after products/update`);
  }
}
