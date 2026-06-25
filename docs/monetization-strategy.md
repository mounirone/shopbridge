# Monetization Strategy

## Pricing model

| Plan | Price | Orders included/mo | Target merchant |
|---|---|---|---|
| Starter | $19/mo | 50 | Testing the model, very low volume |
| Growth | $49/mo | 500 | Established store, steady volume |
| Pro | $99/mo | 5,000 | High-volume, multiple product lines |
| Enterprise | Custom | Unlimited | Multi-store operators, agencies, custom SLA |

**Why per-order-volume tiers rather than flat SaaS pricing or pure usage-based billing:**

- Flat pricing (one price regardless of volume) underprices high-volume merchants relative to the value ShopBridge delivers them (every order routed through Shopify Checkout is itself revenue-bearing for the merchant) and overprices a merchant just testing the waters.
- Pure usage-based billing (price per order, no base fee) is harder for merchants to budget against and creates billing surprise risk — a flash sale shouldn't produce a shock invoice. Tiered base + included volume gives predictability while still scaling revenue with merchant success.
- The tier boundaries (50 / 500 / 5,000) are deliberately round numbers a merchant can self-assess against without needing a calculator — "I do about 200 orders a month" maps obviously to Growth.

## Enforcement mechanics

`CheckoutService.assertWithinPlanLimits()` is the enforcement point — it checks `Subscription.status` (blocking `PAST_DUE`/`CANCELED`) and current-month order count against `ordersIncludedPerMo` *before* creating a Shopify cart, throwing a 402 (`PlanLimitExceededException`) rather than silently degrading. This is a deliberate choice: a merchant hitting their limit mid-flash-sale needs an unambiguous signal (their WooCommerce checkout will show an error) rather than orders silently failing to sync, which would be far worse for trust.

**Open question for product, not yet decided in this blueprint**: should exceeding the limit hard-block checkout (current behavior) or soft-allow with overage billing? Hard-blocking protects margin but risks the merchant's own customers seeing a broken checkout during their highest-value moment (a flash sale). Overage billing (charge $X per order over the included amount, never block) is friendlier but requires metered billing infrastructure beyond what's built here. Recommendation: ship hard-block for MVP (it's already built), revisit once there's real usage data on how often merchants actually hit limits.

## Trial & conversion

- 14-day trial, no card required (`AuthService.register` creates the `Subscription` as `TRIALING` immediately, defaulted to `STARTER` entitlements).
- The dashboard's Billing page should surface trial-days-remaining prominently as that countdown approaches (not yet built — see `mvp-roadmap.md`'s email-delivery gap, since trial-ending reminders are an email, not just a UI element).
- Plan upgrade is self-serve via Stripe Checkout (`BillingService.createCheckoutSession`); downgrade and cancellation go through the Stripe Billing Portal (`createBillingPortalSession`) rather than custom UI, which also means SCA/3DS, payment method updates, and invoice history are handled by Stripe's hosted UI instead of being rebuilt.

## Growth levers beyond the core subscription

- **Expansion within account**: a merchant connecting a second/third store (agencies, multi-brand operators) is incremental orders against the same plan's included volume — Enterprise pricing exists specifically to capture this segment properly rather than forcing them onto Pro and hitting limits constantly.
- **Marketplace/partner channel**: WooCommerce and Shopify both have app marketplaces/partner directories; listing here is a lower-CAC acquisition channel than paid ads for a developer-adjacent tool like this.
- **Usage-based add-ons** (future): SMS order notifications, priority sync (sub-second webhook processing SLA), or dedicated Storefront API rate-limit allocation are natural Pro/Enterprise upsells once the core product has traction — none are built in this blueprint.

## Cost structure awareness

The dominant variable cost at scale is Shopify Storefront/Admin API rate limits (not infrastructure) — high-volume merchants on shared app-level rate limits could become a noisy-neighbor problem. Enterprise-tier merchants are the right place to introduce dedicated rate-limit pools (Shopify Plus merchants get higher limits inherently; this is worth understanding before quoting Enterprise pricing to a high-volume prospect).
