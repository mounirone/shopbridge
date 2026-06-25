import { Body, Controller, Get, Headers, Post, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { BillingService } from './billing.service';
import { CurrentUser, AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';

@ApiTags('billing')
@Controller('billing')
export class BillingController {
  constructor(private billing: BillingService) {}

  @Get('plans')
  getPlans() {
    return this.billing.getPlans();
  }

  @Post('checkout-session')
  createCheckoutSession(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { plan: 'STARTER' | 'GROWTH' | 'PRO' | 'ENTERPRISE'; successUrl: string; cancelUrl: string },
  ) {
    return this.billing.createCheckoutSession(user.merchantId, body.plan, body.successUrl, body.cancelUrl);
  }

  @Post('portal-session')
  createPortalSession(@CurrentUser() user: AuthenticatedUser, @Body() body: { returnUrl: string }) {
    return this.billing.createBillingPortalSession(user.merchantId, body.returnUrl);
  }

  /**
   * Stripe webhook signature verification needs the raw, unparsed body
   * — main.ts boots Nest with rawBody:true specifically so
   * `req.rawBody` is available here without disabling JSON parsing
   * globally (the same mechanism WebhooksController uses for Shopify).
   */
  @Public()
  @Post('webhook')
  handleWebhook(@Req() req: Request, @Headers('stripe-signature') signature: string) {
    return this.billing.handleWebhook(req.rawBody as Buffer, signature);
  }
}
