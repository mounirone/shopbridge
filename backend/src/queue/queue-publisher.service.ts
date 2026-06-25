import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';

export const EXCHANGE_NAME = 'shopbridge.events';

/**
 * Thin publisher around a single topic exchange. Routing keys follow
 * `shopify.<resource>.<action>` (e.g. `shopify.orders.paid`) so each
 * consumer queue binds with a pattern like `shopify.orders.*` without
 * the publisher needing to know who's listening — see
 * docs/queue-architecture.md for the full topology and binding list.
 */
@Injectable()
export class QueuePublisherService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('QueuePublisher');
  private connection: amqp.Connection;
  private channel: amqp.Channel;

  constructor(private config: ConfigService) {}

  async onModuleInit() {
    this.connection = await amqp.connect(this.config.get<string>('RABBITMQ_URL')!);
    this.channel = await this.connection.createChannel();
    await this.channel.assertExchange(EXCHANGE_NAME, 'topic', { durable: true });
  }

  async onModuleDestroy() {
    await this.channel?.close();
    await this.connection?.close();
  }

  async publish(routingKey: string, message: Record<string, unknown>): Promise<void> {
    const ok = this.channel.publish(
      EXCHANGE_NAME,
      routingKey,
      Buffer.from(JSON.stringify(message)),
      { persistent: true, contentType: 'application/json', messageId: crypto.randomUUID() },
    );
    if (!ok) {
      this.logger.warn(`Channel buffer full publishing ${routingKey} — backpressure from RabbitMQ`);
    }
  }
}
