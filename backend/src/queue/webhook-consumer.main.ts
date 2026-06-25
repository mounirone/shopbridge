/**
 * Worker entry for inbound-webhook fan-out consumers that aren't order
 * write-back (product updates, generic logging/audit trail). Same shape
 * as order-sync-consumer.main.ts — see ProductSyncConsumer in
 * product-sync/ for the topic binding ("shopify.products.*").
 */
import { NestFactory } from '@nestjs/core';
import * as amqp from 'amqplib';
import { AppModule } from '../app.module';
import { ProductSyncConsumer } from '../product-sync/product-sync.consumer';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const consumer = app.get(ProductSyncConsumer);
  const connection = await amqp.connect(process.env.RABBITMQ_URL!);
  await consumer.start(connection);
  console.log('ProductSyncConsumer worker started');
}
bootstrap();
