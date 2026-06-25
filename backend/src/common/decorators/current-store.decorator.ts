import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Store } from '@prisma/client';

/**
 * Populated by ApiKeyGuard after resolving the X-ShopBridge-Api-Key header.
 * Usage: createCheckout(@CurrentStore() store: Store)
 */
export const CurrentStore = createParamDecorator((_data: unknown, ctx: ExecutionContext): Store => {
  const request = ctx.switchToHttp().getRequest();
  return request.store;
});
