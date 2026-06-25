/**
 * Standalone worker process entry point (run via `npm run worker:orders`,
 * containerized separately from the HTTP API in docker-compose / k8s — see
 * docs/deployment-guide.md). Kept separate from the HTTP process so order
 * write-back throughput scales independently of API request throughput,
 * and so a worker crash/restart never takes the API down with it.
 */
import { NestFactory } from '@nestjs/core';
import * as amqp from 'amqplib';
import { AppModule } from '../app.module';
import { OrderSyncConsumer } from '../orders/order-sync.consumer';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const consumer = app.get(OrderSyncConsumer);
  const connection = await amqp.connect(process.env.RABBITMQ_URL!);
  await consumer.start(connection);
  console.log('OrderSyncConsumer worker started');
}
bootstrap();
