import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Store } from '@prisma/client';
import { ProductSyncService } from './product-sync.service';
import { SyncWooProductDto } from './dto/sync-woo-product.dto';
import { ManualMapDto } from './dto/manual-map.dto';
import { CurrentUser, AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { CurrentStore } from '../common/decorators/current-store.decorator';
import { ApiKeyGuard } from '../common/guards/api-key.guard';
import { Public } from '../common/decorators/public.decorator';

@ApiTags('products')
@Controller()
export class ProductSyncController {
  constructor(private productSync: ProductSyncService) {}

  /**
   * Called by the WordPress plugin's class-sb-product-sync.php on its
   * scheduled sync (and on-demand from the plugin's "Sync Products"
   * button). Authenticated with the store API key, not a user session.
   */
  @ApiSecurity('store-api-key')
  @Public()
  @UseGuards(ApiKeyGuard)
  @Post('products/sync')
  syncFromWoo(@CurrentStore() store: Store, @Body() dto: SyncWooProductDto) {
    return this.productSync.upsertWooProduct(store.id, dto);
  }

  @Get('products')
  list(@CurrentUser() user: AuthenticatedUser, @Query('storeId') storeId: string) {
    return this.productSync.listProducts(user.merchantId, storeId);
  }

  /**
   * Re-runs SKU auto-mapping on demand from the dashboard's "Auto-map"
   * button, without waiting for the next scheduled Woo product sync.
   */
  @Post('products/:id/auto-map')
  autoMap(@CurrentUser() user: AuthenticatedUser, @Param('id') productId: string, @Query('storeId') storeId: string) {
    return this.productSync.autoMapBySku(storeId, productId);
  }

  @Post('products/manual-map')
  manualMap(@CurrentUser() user: AuthenticatedUser, @Query('storeId') storeId: string, @Body() dto: ManualMapDto) {
    return this.productSync.manualMap(user.merchantId, storeId, dto, user.userId);
  }
}
