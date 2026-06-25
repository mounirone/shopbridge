import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const PAID_STATUSES = ['PROCESSING', 'COMPLETED', 'PARTIALLY_REFUNDED'];

@Injectable()
export class AnalyticsService {
  constructor(private prisma: PrismaService) {}

  async getOverview(merchantId: string, params: { storeId?: string; from?: Date; to?: Date }) {
    const from = params.from ?? new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const to = params.to ?? new Date();

    const storeFilter = params.storeId ? { storeId: params.storeId } : {};
    const baseWhere = { store: { merchantId }, ...storeFilter, createdAt: { gte: from, lte: to } };

    const [revenueAgg, totalOrders, paidOrders, unresolvedMappings, failedWebhooks, inventoryFailures] =
      await this.prisma.$transaction([
        this.prisma.order.aggregate({
          where: { ...baseWhere, status: { in: PAID_STATUSES as any } },
          _sum: { totalCents: true },
        }),
        this.prisma.order.count({ where: baseWhere }),
        this.prisma.order.count({ where: { ...baseWhere, status: { in: PAID_STATUSES as any } } }),
        this.prisma.productMapping.count({
          where: { store: { merchantId }, ...storeFilter, status: { in: ['CONFLICT', 'UNMAPPED'] } },
        }),
        this.prisma.webhookEvent.count({
          where: { store: { merchantId }, ...storeFilter, status: 'FAILED', receivedAt: { gte: from, lte: to } },
        }),
        this.prisma.inventoryLog.count({
          where: { store: { merchantId }, ...storeFilter, errorMessage: { not: null }, createdAt: { gte: from, lte: to } },
        }),
      ]);

    return {
      range: { from, to },
      revenueCents: revenueAgg._sum.totalCents ?? 0,
      orderCount: totalOrders,
      paidOrderCount: paidOrders,
      // "Conversion rate" here = checkouts that actually got paid / all
      // checkout sessions we created. A true storefront-visit conversion
      // rate would need WooCommerce-side analytics we don't have access
      // to — this is the conversion metric ShopBridge itself can see.
      conversionRate: totalOrders > 0 ? paidOrders / totalOrders : 0,
      inventoryIssues: unresolvedMappings,
      syncFailures: failedWebhooks + inventoryFailures,
    };
  }

  async getRevenueTimeseries(merchantId: string, params: { storeId?: string; from?: Date; to?: Date }) {
    const from = params.from ?? new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const to = params.to ?? new Date();
    const storeFilter = params.storeId ? { storeId: params.storeId } : {};

    // Raw SQL for a day-bucketed sum — Prisma's query builder doesn't do
    // date-trunc grouping natively. Prisma.sql fragments keep the
    // optional storeId clause parameterized (no string concatenation).
    const storeClause = params.storeId ? Prisma.sql`AND o."storeId" = ${params.storeId}` : Prisma.empty;

    return this.prisma.$queryRaw`
      SELECT date_trunc('day', "createdAt") AS day, SUM("totalCents")::int AS revenue_cents, COUNT(*)::int AS order_count
      FROM "orders" o
      JOIN "stores" s ON s.id = o."storeId"
      WHERE s."merchantId" = ${merchantId}
        ${storeClause}
        AND o."createdAt" BETWEEN ${from} AND ${to}
        AND o."status" IN ('PROCESSING', 'COMPLETED', 'PARTIALLY_REFUNDED')
      GROUP BY day
      ORDER BY day ASC
    `;
  }
}
