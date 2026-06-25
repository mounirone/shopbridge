import { Controller, Get, Query, Redirect } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ShopifyService } from './shopify.service';
import { CurrentUser, AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';

@ApiTags('shopify')
@Controller('shopify')
export class ShopifyController {
  constructor(private shopify: ShopifyService) {}

  /** Dashboard calls this, then redirects the merchant's browser to the returned URL. */
  @Get('connect')
  async getAuthorizeUrl(@CurrentUser() user: AuthenticatedUser, @Query('storeId') storeId: string, @Query('shopDomain') shopDomain: string) {
    const url = await this.shopify.buildAuthorizeUrl(user.merchantId, storeId, shopDomain);
    return { authorizeUrl: url };
  }

  /** Shopify redirects the merchant's browser here after they approve the install. */
  @Public()
  @Get('callback')
  @Redirect()
  async callback(@Query() query: Record<string, string>) {
    await this.shopify.handleCallback(query);
    return { url: `${process.env.DASHBOARD_BASE_URL}/dashboard?shopify=connected` };
  }
}
