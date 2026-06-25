import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class InventoryService {
  constructor(private prisma: PrismaService) {}

  /** Recent inventory write-back events for the Logs/Inventory pages. */
  async listLogs(merchantId: string, storeId: string, params: { page?: number; pageSize?: number } = {}) {
    const page = params.page ?? 1;
    const pageSize = Math.min(params.pageSize ?? 25, 100);

    const where = { storeId, store: { merchantId } };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.inventoryLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.inventoryLog.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  /**
   * Surfaces inventory events that never successfully wrote back to
   * WooCommerce — these are exactly the "stock differences" the
   * dashboard's Inventory page needs to flag, since a failed write-back
   * means Woo's displayed stock is now stale relative to Shopify's.
   */
  async getStockDiffs(merchantId: string, storeId: string) {
    return this.prisma.inventoryLog.findMany({
      where: {
        storeId,
        store: { merchantId },
        appliedAt: null,
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async getSyncHealth(merchantId: string, storeId: string) {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [store, total24h, failed24h, pending] = await this.prisma.$transaction([
      this.prisma.store.findFirst({
        where: { id: storeId, merchantId },
        include: { wooStore: true },
      }),
      this.prisma.inventoryLog.count({ where: { storeId, store: { merchantId }, createdAt: { gte: since24h } } }),
      this.prisma.inventoryLog.count({
        where: { storeId, store: { merchantId }, createdAt: { gte: since24h }, errorMessage: { not: null } },
      }),
      this.prisma.inventoryLog.count({ where: { storeId, store: { merchantId }, appliedAt: null } }),
    ]);

    return {
      lastHeartbeatAt: store?.wooStore?.lastHeartbeatAt ?? null,
      lastSyncedAt: store?.wooStore?.lastSyncedAt ?? null,
      syncEnabled: store?.wooStore?.syncInventory ?? false,
      eventsLast24h: total24h,
      failuresLast24h: failed24h,
      pendingWriteBacks: pending,
      status: failed24h === 0 && pending === 0 ? 'healthy' : pending > 0 ? 'degraded' : 'attention',
    };
  }
}
