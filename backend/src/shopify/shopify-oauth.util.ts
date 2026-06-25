import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Verifies the `hmac` query parameter Shopify appends to OAuth redirects
 * (install grant + the /shopify/callback redirect). This is a different
 * scheme from webhook HMAC verification (shopify-hmac.util.ts): it's
 * computed over the sorted, concatenated query string rather than the
 * raw request body, per Shopify's OAuth docs.
 */
export function verifyShopifyOAuthHmac(query: Record<string, string>, apiSecret: string): boolean {
  const { hmac, signature, ...rest } = query;
  if (!hmac) return false;

  const message = Object.keys(rest)
    .sort()
    .map((key) => `${key}=${rest[key]}`)
    .join('&');

  const computed = createHmac('sha256', apiSecret).update(message).digest('hex');

  const a = Buffer.from(computed, 'utf8');
  const b = Buffer.from(hmac, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Shopify shop domains must match this exact pattern — guards against open-redirect via a crafted `shop` param. */
export function isValidShopDomain(shop: string): boolean {
  return /^[a-zA-Z0-9][a-zA-Z0-9-]*\.myshopify\.com$/.test(shop);
}
