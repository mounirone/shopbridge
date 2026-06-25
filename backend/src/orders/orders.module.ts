import { Module } from '@nestjs/common';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { OrderSyncConsumer } from './order-sync.consumer';
import { WooCommerceWritebackClient } from './woocommerce-writeback.client';

@Module({
  controllers: [OrdersController],
  providers: [OrdersService, OrderSyncConsumer, WooCommerceWritebackClient],
  exports: [OrderSyncConsumer, WooCommerceWritebackClient],
})
export class OrdersModule {}
