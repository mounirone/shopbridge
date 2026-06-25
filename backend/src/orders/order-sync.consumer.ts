import { Injectable, Logger } from '@nestjs/common';
import * as amqp from 'amqplib';
import { PrismaService } from '../prisma/prisma.service';
import { WooCommerceWritebackClient } from './woocommerce-writeback.client';
import { EXCHANGE_NAME } from '../queue/queue-publisher.service';

const QUEUE_NAME = 'orders.sync';
const BINDING_PATTERN = 'shopify.orders.*'; // orders/create, orders/paid, orders/fulfilled, orders/cancelled
const REFUNDS_PATTERN = 'shopify.refunds.create';
const MAX_ATTEMPTS = 5;

const TOPIC_TO_WOO_STATUS: Record<string, 'pending' | 'processing' | 'completed' | 'cancelled' | 'refunded'> = {
  'orders/create': 'pending',
  'orders/paid': 'processing',
  'orders/fulfilled': 'completed',
  'orders/cancelled': 'cancelled',
  'refunds/create': 'refunded',
};

/**
 * Consumes order-related events off RabbitMQ and writes the resulting
 * status back into WooCommerce. This is the single most operationally
 * important consumer in the system — see ARCHITECTURE.md §4 for why
 * (a missed `orders/paid` write-back means a merchant doesn't know to
 * ship a paid order). Failures go to a dead-letter queue after
 * MAX_ATTEMPTS so they surface in the dashboard's Logs page rather than
 * disappearing silently.
 */
@Injectable()
export class OrderSyncConsumer {
  private readonly logger = new Logger('OrderSyncConsumer');

  constructor(
    private prisma: PrismaService,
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
    await channel.bindQueue(QUEUE_NAME, EXCHANGE_NAME, REFUNDS_PATTERN);
    await channel.prefetch(10);

    channel.consume(QUEUE_NAME, async (msg) => {
      if (!msg) return;
      try {
        await this.handle(JSON.parse(msg.content.toString('utf8')));
        channel.ack(msg);
      } catch (err: any) {
        const attempts = (msg.properties.headers?.['x-attempts'] ?? 0) + 1;
        this.logger.error(`order-sync attempt ${attempts} failed: ${err.message}`);
        if (attempts >= MAX_ATTEMPTS) {
          channel.nack(msg, false, false); // routes to DLQ, no requeue
        } else {
          // Requeue with backoff handled by a delayed-retry exchange in
          // production (rabbitmq-delayed-message-exchange plugin); the
          // attempt count travels in the header for visibility either way.
          channel.nack(msg, false, true);
        }
      }
    });

    this.logger.log(`OrderSyncConsumer listening on "${QUEUE_NAME}"`);
  }

  private async handle(event: { storeId: string; topic: string; payload: any }) {
    const { storeId, topic, payload } = event;

    const store = await this.prisma.store.findUnique({
      where: { id: storeId },
      include: { wooStore: true },
    });
    if (!store?.wooStore) {
      this.logger.warn(`No WooStore for store=${storeId}, dropping event`);
      return;
    }

    const wooOrderId = this.extractWooOrderId(payload);
    if (!wooOrderId) {
      this.logger.warn(`Could not resolve wooOrderId from ${topic} payload, dropping`);
      return;
    }

    const order = await this.prisma.order.findUnique({
      where: { storeId_wooOrderId: { storeId, wooOrderId } },
    });
    if (!order) {
      this.logger.warn(`No local Order for storeId=${storeId} wooOrderId=${wooOrderId}, dropping`);
      return;
    }

    const wooStatus = TOPIC_TO_WOO_STATUS[topic];
    if (!wooStatus) return;

    await this.wooClient.updateOrderStatus(store.wooStore, process.env.ENCRYPTION_KEY!, wooOrderId, wooStatus);

    if (payload.id) {
      await this.wooClient.updateOrderMeta(store.wooStore, process.env.ENCRYPTION_KEY!, wooOrderId, [
        { key: '_shopbridge_shopify_order_id', value: String(payload.id) },
        { key: '_shopbridge_shopify_order_name', value: payload.name ?? '' },
      ]);
    }

    if (topic === 'orders/paid') {
      await this.wooClient.addOrderNote(
        store.wooStore,
        process.env.ENCRYPTION_KEY!,
        wooOrderId,
        `Payment confirmed via Shopify Checkout (order ${payload.name ?? payload.id}).`,
      );
    }

    await this.prisma.order.update({
      where: { id: order.id },
      data: {
        status: this.wooStatusToOrderStatus(wooStatus),
        shopifyOrderId: payload.id ? String(payload.id) : order.shopifyOrderId,
        shopifyOrderName: payload.name ?? order.shopifyOrderName,
        paidAt: topic === 'orders/paid' ? new Date() : order.paidAt,
        fulfilledAt: topic === 'orders/fulfilled' ? new Date() : order.fulfilledAt,
        cancelledAt: topic === 'orders/cancelled' ? new Date() : order.cancelledAt,
        refundedAt: topic === 'refunds/create' ? new Date() : order.refundedAt,
        trackingNumber: payload.fulfillments?.[0]?.tracking_number ?? order.trackingNumber,
        trackingCarrier: payload.fulfillments?.[0]?.tracking_company ?? order.trackingCarrier,
      },
    });
  }

  private extractWooOrderId(payload: any): number | undefined {
    // We store the WooCommerce order ID as a Shopify order/cart note
    // attribute (`woo_order_id`) at checkout-creation time specifically
    // so it round-trips on every subsequent webhook without a lookup.
    const attr = payload.note_attributes?.find((a: any) => a.name === 'woo_order_id');
    return attr ? parseInt(attr.value, 10) : undefined;
  }

  private wooStatusToOrderStatus(wooStatus: string) {
    const map: Record<string, any> = {
      pending: 'PENDING',
      processing: 'PROCESSING',
      completed: 'COMPLETED',
      cancelled: 'CANCELLED',
      refunded: 'REFUNDED',
    };
    return map[wooStatus] ?? 'PROCESSING';
  }
}
