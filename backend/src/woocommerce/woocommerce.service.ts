import { BadGatewayException, Injectable, NotFoundException } from '@nestjs/common';
import axios from 'axios';
import { PrismaService } from '../prisma/prisma.service';
import { encrypt } from '../common/utils/encryption.util';
import { ConnectWooDto } from './dto/connect-woo.dto';

@Injectable()
export class WooCommerceService {
  constructor(private prisma: PrismaService) {}

  /**
   * Verifies the supplied REST API credentials work before persisting
   * anything — a bad consumer key/secret should fail fast in the
   * dashboard's "Connect WooCommerce" form rather than surfacing later
   * as a mysterious checkout failure.
   */
  private async validateConnection(siteUrl: string, consumerKey: string, consumerSecret: string) {
    try {
      const res = await axios.get(`${siteUrl.replace(/\/$/, '')}/wp-json/wc/v3/products`, {
        params: { per_page: 1 },
        auth: { username: consumerKey, password: consumerSecret },
        timeout: 10_000,
      });
      return res.status === 200;
    } catch {
      throw new BadGatewayException('Could not authenticate with the WooCommerce REST API at the given site URL');
    }
  }

  async connect(merchantId: string, dto: ConnectWooDto) {
    const store = await this.prisma.store.findFirst({ where: { id: dto.storeId, merchantId } });
    if (!store) throw new NotFoundException('Store not found');

    await this.validateConnection(dto.siteUrl, dto.consumerKey, dto.consumerSecret);

    const encryptionKey = process.env.ENCRYPTION_KEY!;
    const wooStore = await this.prisma.wooStore.upsert({
      where: { storeId: dto.storeId },
      create: {
        storeId: dto.storeId,
        siteUrl: dto.siteUrl,
        consumerKeyEnc: encrypt(dto.consumerKey, encryptionKey),
        consumerSecretEnc: encrypt(dto.consumerSecret, encryptionKey),
      },
      update: {
        siteUrl: dto.siteUrl,
        consumerKeyEnc: encrypt(dto.consumerKey, encryptionKey),
        consumerSecretEnc: encrypt(dto.consumerSecret, encryptionKey),
      },
    });

    await this.prisma.store.update({ where: { id: dto.storeId }, data: { status: 'ACTIVE' } });
    await this.prisma.auditLog.create({
      data: { merchantId, storeId: dto.storeId, action: 'woocommerce.connected', metadata: { siteUrl: dto.siteUrl } },
    });

    return wooStore;
  }

  /**
   * Called by the plugin (class-sb-api-client.php) on its periodic cron
   * ping so the dashboard can distinguish "connected and healthy" from
   * "connected but the site has gone quiet" (plugin deactivated, site
   * down, firewall change, etc.).
   */
  async heartbeat(storeId: string, meta: { wooVersion?: string; wpVersion?: string; pluginVersion?: string }) {
    return this.prisma.wooStore.update({
      where: { storeId },
      data: { lastHeartbeatAt: new Date(), ...meta },
    });
  }

  async updateSyncSettings(
    merchantId: string,
    storeId: string,
    settings: { syncProducts?: boolean; syncInventory?: boolean; syncOrders?: boolean },
  ) {
    const store = await this.prisma.store.findFirst({ where: { id: storeId, merchantId } });
    if (!store) throw new NotFoundException('Store not found');
    return this.prisma.wooStore.update({ where: { storeId }, data: settings });
  }

  async disconnect(merchantId: string, storeId: string) {
    const store = await this.prisma.store.findFirst({ where: { id: storeId, merchantId } });
    if (!store) throw new NotFoundException('Store not found');
    return this.prisma.store.update({ where: { id: storeId }, data: { status: 'DISCONNECTED' } });
  }
}
