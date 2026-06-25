import { Body, Controller, Delete, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Store } from '@prisma/client';
import { WooCommerceService } from './woocommerce.service';
import { ConnectWooDto } from './dto/connect-woo.dto';
import { CurrentUser, AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { CurrentStore } from '../common/decorators/current-store.decorator';
import { ApiKeyGuard } from '../common/guards/api-key.guard';
import { Public } from '../common/decorators/public.decorator';

@ApiTags('woocommerce')
@Controller('woocommerce')
export class WooCommerceController {
  constructor(private woo: WooCommerceService) {}

  @Post('connect')
  connect(@CurrentUser() user: AuthenticatedUser, @Body() dto: ConnectWooDto) {
    return this.woo.connect(user.merchantId, dto);
  }

  @Patch('stores/:id/settings')
  updateSettings(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') storeId: string,
    @Body() settings: { syncProducts?: boolean; syncInventory?: boolean; syncOrders?: boolean },
  ) {
    return this.woo.updateSyncSettings(user.merchantId, storeId, settings);
  }

  @Delete('stores/:id')
  disconnect(@CurrentUser() user: AuthenticatedUser, @Param('id') storeId: string) {
    return this.woo.disconnect(user.merchantId, storeId);
  }

  /** Plugin cron ping — see class-sb-api-client.php — authenticated via store API key. */
  @ApiSecurity('store-api-key')
  @Public()
  @UseGuards(ApiKeyGuard)
  @Post('heartbeat')
  heartbeat(
    @CurrentStore() store: Store,
    @Body() meta: { wooVersion?: string; wpVersion?: string; pluginVersion?: string },
  ) {
    return this.woo.heartbeat(store.id, meta);
  }
}
