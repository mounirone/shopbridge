import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class OrdersService {
  constructor(private prisma: PrismaService) {}

  async list(merchantId: string, params: { storeId?: string; status?: string; page?: number; pageSize?: number }) {
    const page = params.page ?? 1;
    const pageSize = Math.min(params.pageSize ?? 25, 100);

    const where = {
      store: { merchantId },
      ...(params.storeId ? { storeId: params.storeId } : {}),
      ...(params.status ? { status: params.status as any } : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: { items: true },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.order.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  async findOne(merchantId: string, orderId: string) {
    return this.prisma.order.findFirst({
      where: { id: orderId, store: { merchantId } },
      include: { items: true, store: true },
    });
  }
}
