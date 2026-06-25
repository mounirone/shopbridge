import { IsOptional, IsString } from 'class-validator';

export class ManualMapDto {
  @IsString()
  productId: string; // ShopBridge Product.id

  @IsOptional()
  @IsString()
  variantId?: string; // ShopBridge ProductVariant.id, omit for simple (non-variable) products

  @IsString()
  shopifyProductId: string; // gid://shopify/Product/...

  @IsString()
  shopifyVariantId: string; // gid://shopify/ProductVariant/...
}
