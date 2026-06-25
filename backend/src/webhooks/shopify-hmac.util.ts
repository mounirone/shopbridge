import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Verifies the X-Shopify-Hmac-Sha256 header against the raw request body.
 * MUST be computed over the raw, unparsed bytes — if Express/body-parser
 * has already JSON.parse()'d and re-serialized the body, whitespace
 * differences will break verification. See main.ts / webhooks.module.ts
 * for the raw-body middleware wired in specifically for this route.
 */
export function verifyShopifyHmac(rawBody: Buffer, hmacHeader: string, webhookSecret: string): boolean {
  const computed = createHmac('sha256', webhookSecret).update(rawBody).digest('base64');
  const a = Buffer.from(computed);
  const b = Buffer.from(hmacHeader ?? '');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
