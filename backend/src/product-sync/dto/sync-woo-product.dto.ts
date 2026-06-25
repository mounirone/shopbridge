import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

class WooVariationDto {
  @IsInt()
  id: number;

  @IsOptional()
  @IsString()
  sku?: string;

  @IsOptional()
  attributes?: Record<string, string>;

  @IsOptional()
  @IsNumber()
  priceCents?: number;

  @IsOptional()
  @IsInt()
  stockQuantity?: number;
}

/** Mirrors the payload built by class-sb-product-sync.php for one product. */
export class SyncWooProductDto {
  @IsInt()
  id: number;

  @IsOptional()
  @IsString()
  sku?: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsNumber()
  priceCents?: number;

  @IsOptional()
  @IsInt()
  stockQuantity?: number;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WooVariationDto)
  variations?: WooVariationDto[];
}
