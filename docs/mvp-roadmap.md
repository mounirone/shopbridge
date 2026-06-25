# MVP Roadmap

This blueprint implements the full core transaction loop end-to-end: connect a store, sync products, take a payment through Shopify Checkout, and sync the order and inventory back. What it deliberately does **not** implement is listed below, ordered by what blocks a first real (non-test) merchant.

## Already built (this repository)

- WordPress plugin: settings UI, product sync (reactive + scheduled), checkout gateway, order-status display, inventory force-sync, SaaS-to-WP admin notices
- Backend: auth (email/password + Google OAuth), merchant/team management, store CRUD + API key issuance, WooCommerce connect + heartbeat, Shopify OAuth install, product sync + SKU auto-mapping, checkout creation, webhook ingestion + queue fan-out, order write-back, inventory write-back, analytics overview, Stripe billing (checkout, portal, webhook-driven subscription state)
- Dashboard: auth, store settings, product mapping review, orders list, inventory health + diffs, sync logs, billing/plan management

## Blocking a first real merchant

1. **Email delivery.** `MerchantService.inviteMember` creates a placeholder `User` but never sends an invite email — there's no transactional email provider wired in at all (registration confirmation, password reset, invite links, "your sync failed" alerts). This is the single biggest gap; pick Postmark/SES/Resend and wire a `NotificationsModule`.
2. **Password reset flow.** `AuthModule` has register/login/refresh but no `forgot-password`/`reset-password` endpoints. Needed before any real user can recover a lost password.
3. **Manual product mapping UI.** The backend's `POST /products/manual-map` exists; the dashboard's Products page only exposes "Try auto-map." A merchant with a `CONFLICT` mapping currently has no UI path to resolve it manually.
4. **Refund handling on the Woo side.** `refunds/create` is consumed and writes order status, but doesn't create a corresponding WooCommerce refund record (just a status change) — a merchant reconciling books needs the actual refund line items reflected in Woo.
5. **Test coverage.** Zero automated tests exist in this blueprint. At minimum: `CheckoutService` (idempotency, plan-limit enforcement), HMAC verification utilities, and the product auto-mapping conflict logic are the highest-risk-of-silent-bug areas to cover first.

## Important but not launch-blocking

- Plugin auto-update mechanism (currently: manual upload of new plugin zips)
- Bulk manual-mapping (CSV import of SKU↔variant overrides for large catalogs)
- Multi-currency checkout (currently assumes the Woo store's currency matches Shopify's)
- Abandoned-checkout recovery (Shopify fires `checkouts/create`/`checkouts/update` webhooks this blueprint doesn't subscribe to)
- Webhook replay UI (currently: dead-lettered messages require manual RabbitMQ inspection, see `queue-architecture.md`)

## Suggested sequencing

Weeks 1–2: email provider + password reset (#1, #2) — these are infrastructure every other feature assumes exists.
Weeks 3–4: manual mapping UI (#3) + first test suite pass (#5).
Weeks 5–6: refund line-item write-back (#4) + closed beta with 3–5 real merchants.
