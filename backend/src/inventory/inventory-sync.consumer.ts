import { Injectable, Logger } from '@nestjs/common';
import * as amqp from 'amqplib';
import { PrismaService } from '../prisma/prisma.service';
import { ShopifyInventoryClient } from './shopify-inventory.client';
import { WooCommerceWritebackClient } from '../orders/woocommerce-writeback.client';
import { EXCHANGE_NAME } from '../queue/queue-publisher.service';

const QUEUE_NAME = 'inventory.sync';
const BINDING_PATTERN = 'shopify.inventory_levels.*';
const MAX_ATTEMPTS = 5;

/**
 * Implements the brief's "Shopify -> Webhook -> Queue -> WooCommerce API"
 * inventory flow. Shopify is treated as the source of truth for stock
 * once a store is live (Shopify Checkout is where the actual sale
 * happens, so its inventory_levels/update events are the freshest
 * signal — WooCommerce stock is a downstream mirror, not the other way
 * around).
 */
@Injectable()
export class InventorySyncConsumer {
  private readonly logger = new Logger('InventorySyncConsumer');

  constructor(
    private prisma: PrismaService,
    private shopifyInventory: ShopifyInventoryClient,
    private wooClient: WooCommerceWritebackClient,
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
        this.logger.error(`inventory-sync attempt ${attempts} failed: ${err.message}`);
        if (attempts >= MAX_ATTEMPTS) {
          channel.nack(msg, false, false);
        } else {
          channel.nack(msg, false, true);
        }
      }
    });

    this.logger.log(`InventorySyncConsumer listening on "${QUEUE_NAME}"`);
  }

  private async handle(event: { storeId: string; topic: string; payload: any }) {
    const { storeId, payload } = event;

    const store = await this.prisma.store.findUnique({
      where: { id: storeId },
      include: { wooStore: true, shopifyStore: true },
    });
    if (!store?.wooStore || !store.shopifyStore) {
      this.logger.warn(`Missing Woo/Shopify pairing for store=${storeId}, dropping inventory event`);
      return;
    }
    if (!store.wooStore.syncInventory) {
      return; // merchant has inventory sync toggled off in settings
    }

    const inventoryItemId: number = payload.inventory_item_id;
    const available: number = payload.available;

    const resolved = await this.shopifyInventory.resolveInventoryItem(
      store.shopifyStore.shopDomain,
      store.shopifyStore.accessTokenEnc,
      process.env.ENCRYPTION_KEY!,
      inventoryItemId,
    );
    if (!resolved) {
      this.logger.warn(`Could not resolve inventory_item_id=${inventoryItemId} to a variant`);
      return;
    }

    const mapping = await this.prisma.productMapping.findFirst({
      where: { storeId, shopifyVariantId: resolved.variantId },
      include: { product: true, variant: true },
    });
    if (!mapping) {
      // Not every Shopify SKU change is necessarily ours (a merchant may
      // sell other things through the same Shopify store); silently skip.
      return;
    }

    const logEntry = await this.prisma.inventoryLog.create({
      data: {
        storeId,
        sku: resolved.sku ?? mapping.variant?.sku ?? mapping.product.sku ?? 'unknown',
        source: 'SHOPIFY',
        previousQty: mapping.variant?.stockQuantity ?? mapping.product.stockQuantity ?? null,
        newQty: available,
        reason: 'shopify_webhook',
      },
    });

    try {
      if (mapping.variant?.wooVariationId) {
        await this.wooClient.updateVariationStock(
          store.wooStore,
          process.env.ENCRYPTION_KEY!,
          mapping.product.wooProductId,
          mapping.variant.wooVariationId,
          available,
        );
        await this.prisma.productVariant.update({
          where: { id: mapping.variant.id },
          data: { stockQuantity: available },
        });
      } else {
        await this.wooClient.updateStock(store.wooStore, process.env.ENCRYPTION_KEY!, mapping.product.wooProductId, available);
        await this.prisma.product.update({
          where: { id: mapping.product.id },
          data: { stockQuantity: available },
        });
      }

      await this.prisma.inventoryLog.update({
        where: { id: logEntry.id },
        data: { appliedAt: new Date() },
      });
    } catch (err: any) {
      await this.prisma.inventoryLog.update({
        where: { id: logEntry.id },
        data: { errorMessage: err.message },
      });
      throw err; // let the consumer's retry/DLQ policy take over
    }
  }
}
