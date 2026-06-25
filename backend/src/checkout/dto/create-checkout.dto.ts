import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

class CheckoutLineItemDto {
  @IsInt()
  wooProductId: number;

  @IsOptional()
  @IsInt()
  wooVariationId?: number;

  @IsOptional()
  @IsString()
  sku?: string;

  @IsInt()
  @Min(1)
  quantity: number;
}

class CheckoutCustomerDto {
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  firstName?: string;

  @IsOptional()
  @IsString()
  lastName?: string;
}

class CheckoutAddressDto {
  @IsOptional() @IsString() address1?: string;
  @IsOptional() @IsString() address2?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsString() province?: string;
  @IsOptional() @IsString() zip?: string;
  @IsOptional() @IsString() country?: string;
}

class CheckoutDiscountDto {
  @IsString()
  code: string;
}

/**
 * Payload the WordPress plugin sends from class-sb-checkout.php at the
 * moment "Place Order" is clicked. `externalOrderId` is the WooCommerce
 * order ID — the idempotency key for this whole flow (see CheckoutService).
 */
export class CreateCheckoutDto {
  @IsInt()
  externalOrderId: number;

  @IsString()
  currency: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CheckoutLineItemDto)
  lineItems: CheckoutLineItemDto[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CheckoutCustomerDto)
  customer?: CheckoutCustomerDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CheckoutAddressDto)
  shippingAddress?: CheckoutAddressDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CheckoutDiscountDto)
  discounts?: CheckoutDiscountDto[];

  @IsOptional()
  @IsString()
  returnUrl?: string;
}
