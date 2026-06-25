import { createHash, randomBytes } from 'crypto';

/**
 * Store API keys (used by the WordPress plugin to authenticate) are
 * generated once, shown to the merchant exactly once, and stored only
 * as a SHA-256 hash — identical pattern to how you'd handle a password
 * or a Stripe-style secret key. `prefix` is retained in cleartext so
 * the dashboard can show "sk_live_a1b2••••" without ever re-deriving
 * the full key.
 */
export function generateApiKey(): { key: string; hash: string; prefix: string } {
  const key = `sk_live_${randomBytes(24).toString('hex')}`;
  const hash = createHash('sha256').update(key).digest('hex');
  const prefix = key.slice(0, 16);
  return { key, hash, prefix };
}

export function hashApiKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}
