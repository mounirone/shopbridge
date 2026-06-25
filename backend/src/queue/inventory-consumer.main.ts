/**
 * Worker entry for the inventory_levels/update consumer. Binds
 * "shopify.inventory_levels.*" and writes stock back into WooCommerce —
 * see InventorySyncConsumer in inventory/ for the handler.
 */
import { NestFactory } from '@nestjs/core';
import * as amqp from 'amqplib';
import { AppModule } from '../app.module';
import { InventorySyncConsumer } from '../inventory/inventory-sync.consumer';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const consumer = app.get(InventorySyncConsumer);
  const connection = await amqp.connect(process.env.RABBITMQ_URL!);
  await consumer.start(connection);
  console.log('InventorySyncConsumer worker started');
}
bootstrap();
