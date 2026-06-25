import { Module } from '@nestjs/common';
import { CheckoutController } from './checkout.controller';
import { CheckoutService } from './checkout.service';
import { ShopifyCartClient } from './shopify-cart.client';

@Module({
  controllers: [CheckoutController],
  providers: [CheckoutService, ShopifyCartClient],
})
export class CheckoutModule {}
