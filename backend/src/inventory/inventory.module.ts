import { Module } from '@nestjs/common';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';
import { InventorySyncConsumer } from './inventory-sync.consumer';
import { ShopifyInventoryClient } from './shopify-inventory.client';
import { OrdersModule } from '../orders/orders.module';

@Module({
  imports: [OrdersModule], // reuses WooCommerceWritebackClient exported by OrdersModule
  controllers: [InventoryController],
  providers: [InventoryService, InventorySyncConsumer, ShopifyInventoryClient],
  exports: [InventorySyncConsumer],
})
export class InventoryModule {}
