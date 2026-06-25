import { Controller, Headers, HttpCode, Post, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { WebhooksService } from './webhooks.service';
import { Public } from '../common/decorators/public.decorator';

@ApiTags('webhooks')
@Public()
@Controller('webhooks')
export class WebhooksController {
  constructor(private webhooks: WebhooksService) {}

  /**
   * Single endpoint for every Shopify webhook topic this app subscribes
   * to. Shopify identifies the topic and shop via headers, not the URL,
   * so one route handles orders/create, orders/paid, refunds/create, etc.
   * Always returns 2xx quickly (see WebhooksService) — Shopify disables
   * a webhook subscription after enough consecutive non-2xx/timeout
   * responses, so this handler must never be slow or throw for
   * conditions that aren't genuinely fatal (auth failure, bad signature).
   */
  @Post('shopify')
  @HttpCode(200)
  async receiveShopifyWebhook(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('x-shopify-shop-domain') shopDomain: string,
    @Headers('x-shopify-topic') topic: string,
    @Headers('x-shopify-webhook-id') webhookId: string,
    @Headers('x-shopify-hmac-sha256') hmacHeader: string,
  ) {
    await this.webhooks.handleShopifyWebhook(
      shopDomain,
      topic,
      webhookId,
      req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {})),
      hmacHeader,
    );
    return { received: true };
  }
}
