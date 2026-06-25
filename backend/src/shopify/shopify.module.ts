import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ShopifyController } from './shopify.controller';
import { ShopifyService } from './shopify.service';
import { ShopifyOAuthClient } from './shopify-oauth.client';

@Module({
  imports: [JwtModule.register({})],
  controllers: [ShopifyController],
  providers: [ShopifyService, ShopifyOAuthClient],
  exports: [ShopifyService],
})
export class ShopifyModule {}
