import { Module } from '@nestjs/common';
import { ProductSyncController } from './product-sync.controller';
import { ProductSyncService } from './product-sync.service';
import { ProductSyncConsumer } from './product-sync.consumer';
import { ShopifyProductClient } from './shopify-product.client';

@Module({
  controllers: [ProductSyncController],
  providers: [ProductSyncService, ProductSyncConsumer, ShopifyProductClient],
  exports: [ProductSyncConsumer, ProductSyncService],
})
export class ProductSyncModule {}
