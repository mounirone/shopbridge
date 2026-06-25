import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { hashApiKey } from '../utils/api-key.util';

/**
 * Authenticates requests from the WordPress plugin. The plugin sends
 * `X-ShopBridge-Api-Key`; we hash and look up the owning Store, then
 * attach it to the request so handlers/decorators (@CurrentStore) can
 * use it without a second DB round trip.
 *
 * Deliberately does NOT use JWT here — plugin credentials are long-lived,
 * machine-to-machine, and rotated independently of any human session.
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const apiKey = request.headers['x-shopbridge-api-key'];

    if (!apiKey || typeof apiKey !== 'string') {
      throw new UnauthorizedException('Missing X-ShopBridge-Api-Key header');
    }

    const store = await this.prisma.store.findUnique({
      where: { apiKeyHash: hashApiKey(apiKey) },
      include: { wooStore: true, shopifyStore: true },
    });

    if (!store || store.status === 'DISCONNECTED') {
      throw new UnauthorizedException('Invalid or disconnected API key');
    }

    request.store = store;
    return true;
  }
}
