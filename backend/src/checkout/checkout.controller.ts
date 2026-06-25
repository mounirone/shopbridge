import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CheckoutService } from './checkout.service';
import { CreateCheckoutDto } from './dto/create-checkout.dto';
import { ApiKeyGuard } from '../common/guards/api-key.guard';
import { CurrentStore } from '../common/decorators/current-store.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Store } from '@prisma/client';

/**
 * Called exclusively by the WordPress plugin (class-sb-checkout.php),
 * authenticated with the per-store API key rather than a user JWT —
 * @Public() opts this controller out of the global JwtAuthGuard, and
 * ApiKeyGuard enforces its own auth in its place.
 */
@ApiTags('checkout')
@ApiSecurity('store-api-key')
@Public()
@UseGuards(ApiKeyGuard)
@Controller('checkout')
export class CheckoutController {
  constructor(private checkout: CheckoutService) {}

  @Post('create')
  create(@CurrentStore() store: Store, @Body() dto: CreateCheckoutDto) {
    return this.checkout.createCheckout(store, dto);
  }
}
