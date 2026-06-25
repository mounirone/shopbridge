import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Store } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ShopifyProductClient } from './shopify-product.client';
import { ManualMapDto } from './dto/manual-map.dto';

@Injectable()
export class ProductSyncService {
  private readonly logger = new Logger('ProductSyncService');

  constructor(
    private prisma: PrismaService,
    private shopifyProducts: ShopifyProductClient,
  ) {}

  async listProducts(merchantId: string, storeId: string) {
    return this.prisma.product.findMany({
      where: { storeId, store: { merchantId } },
      include: { variants: true, mappings: true },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Upserts the Woo-side catalog snapshot. Called by the plugin's
   * scheduled product sync (class-sb-product-sync.php) and, separately,
   * triggered automatically whenever a `products/update` Shopify webhook
   * arrives for a SKU we already track — see ProductSyncConsumer.
   */
  async upsertWooProduct(
    storeId: string,
    woo: {
      id: number;
      sku?: string;
      name: string;
      description?: string;
      priceCents?: number;
      stockQuantity?: number;
      imageUrl?: string;
      status?: string;
      variations?: { id: number; sku?: string; attributes?: Record<string, string>; priceCents?: number; stockQuantity?: number }[];
    },
  ) {
    const product = await this.prisma.product.upsert({
      where: { storeId_wooProductId: { storeId, wooProductId: woo.id } },
      create: {
        storeId,
        wooProductId: woo.id,
        sku: woo.sku,
        name: woo.name,
        description: woo.description,
        priceCents: woo.priceCents,
        stockQuantity: woo.stockQuantity,
        imageUrl: woo.imageUrl,
        status: woo.status ?? 'publish',
        syncedAt: new Date(),
      },
      update: {
        sku: woo.sku,
        name: woo.name,
        description: woo.description,
        priceCents: woo.priceCents,
        stockQuantity: woo.stockQuantity,
        imageUrl: woo.imageUrl,
        status: woo.status ?? 'publish',
        syncedAt: new Date(),
      },
    });

    for (const variation of woo.variations ?? []) {
      await this.prisma.productVariant.upsert({
        where: {
          // composite uniqueness on (productId, wooVariationId) isn't declared
          // in the schema as a literal @@unique to keep the example schema
          // shorter — production would add @@unique([productId, wooVariationId])
          // and use it here instead of this findFirst+create/update pattern.
          id: (await this.prisma.productVariant.findFirst({
            where: { productId: product.id, wooVariationId: variation.id },
          }))?.id ?? '__none__',
        },
        create: {
          productId: product.id,
          wooVariationId: variation.id,
          sku: variation.sku,
          attributes: variation.attributes,
          priceCents: variation.priceCents,
          stockQuantity: variation.stockQuantity,
        },
        update: {
          sku: variation.sku,
          attributes: variation.attributes,
          priceCents: variation.priceCents,
          stockQuantity: variation.stockQuantity,
        },
      }).catch(() => null); // tolerate the __none__ sentinel miss on first sync
    }

    await this.autoMapBySku(storeId, product.id);
    return product;
  }

  /**
   * Automatic mapping strategy: match on SKU (variant SKU first, falling
   * back to the parent product's SKU for simple products). A SKU that
   * matches more than one Shopify variant is flagged CONFLICT rather than
   * guessed at — silently picking the wrong variant would route a real
   * customer's payment to the wrong product, which is worse than leaving
   * it for a human to resolve in the dashboard.
   */
  async autoMapBySku(storeId: string, productId: string) {
    const store = await this.prisma.store.findUnique({ where: { id: storeId }, include: { shopifyStore: true } });
    if (!store?.shopifyStore) return;

    const product = await this.prisma.product.findUnique({ where: { id: productId }, include: { variants: true } });
    if (!product) return;

    const shopifyVariants = await this.shopifyProducts.listVariants(
      store.shopifyStore.shopDomain,
      store.shopifyStore.accessTokenEnc,
      process.env.ENCRYPTION_KEY!,
    );
    const bySku = new Map<string, typeof shopifyVariants>();
    for (const v of shopifyVariants) {
      if (!v.sku) continue;
      bySku.set(v.sku, [...(bySku.get(v.sku) ?? []), v]);
    }

    const candidates = product.variants.length > 0
      ? product.variants.map((v) => ({ variantId: v.id, sku: v.sku }))
      : [{ variantId: undefined as string | undefined, sku: product.sku }];

    for (const candidate of candidates) {
      if (!candidate.sku) continue;
      const matches = bySku.get(candidate.sku) ?? [];

      if (matches.length === 0) continue; // leave UNMAPPED, no mapping row needed

      const status = matches.length === 1 ? 'MAPPED' : 'CONFLICT';
      const match = matches[0];

      await this.prisma.productMapping.upsert({
        where: {
          storeId_productId_variantId: {
            storeId,
            productId,
            variantId: candidate.variantId ?? null as any,
          },
        },
        create: {
          storeId,
          productId,
          variantId: candidate.variantId,
          shopifyProductId: match.productId,
          shopifyVariantId: match.id,
          method: 'AUTO_SKU',
          status,
        },
        update: {
          shopifyProductId: match.productId,
          shopifyVariantId: match.id,
          method: 'AUTO_SKU',
          status,
        },
      });
    }
  }

  /** Merchant-initiated override from the dashboard's Products page. */
  async manualMap(merchantId: string, storeId: string, dto: ManualMapDto, userId: string) {
    const product = await this.prisma.product.findFirst({ where: { id: dto.productId, storeId, store: { merchantId } } });
    if (!product) throw new NotFoundException('Product not found');

    return this.prisma.productMapping.upsert({
      where: {
        storeId_productId_variantId: { storeId, productId: dto.productId, variantId: (dto.variantId ?? null) as any },
      },
      create: {
        storeId,
        productId: dto.productId,
        variantId: dto.variantId,
        shopifyProductId: dto.shopifyProductId,
        shopifyVariantId: dto.shopifyVariantId,
        method: 'MANUAL',
        status: 'MAPPED',
        confirmedByUserId: userId,
      },
      update: {
        shopifyProductId: dto.shopifyProductId,
        shopifyVariantId: dto.shopifyVariantId,
        method: 'MANUAL',
        status: 'MAPPED',
        confirmedByUserId: userId,
      },
    });
  }
}
