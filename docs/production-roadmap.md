# Production Roadmap

Once the MVP gaps in `mvp-roadmap.md` are closed and the platform has paying merchants, these are the investments that matter for reliability at scale (target: 10,000 stores, 1M orders/month, per the original spec).

## Observability

- **Sentry** for both backend (NestJS SDK, already has `SENTRY_DSN` in `.env.example`) and dashboard (Next.js SDK) — currently unwired; errors only reach `console`/Pino logs.
- **Prometheus + Grafana**: expose a `/metrics` endpoint (via `@willsoto/nestjs-prometheus`) tracking, at minimum: checkout creation latency/error rate, webhook processing lag (time between `WebhookEvent.receivedAt` and `processedAt`), queue depth per worker, and per-merchant order-volume-vs-plan-limit (a leading indicator for upsell *and* for spotting a merchant about to hit `PlanLimitExceededException` mid-flash-sale).
- **Structured logging**: `nestjs-pino` is already a dependency; ensure every log line includes `merchantId`/`storeId` where available so a single merchant's issue can be filtered out of the global log stream.

## Reliability

- **DLQ replay tooling**: an admin-only endpoint/CLI to re-publish dead-lettered messages after a root cause (e.g. an expired Woo credential) is fixed, rather than the current manual RabbitMQ-console process.
- **Webhook backfill**: a manual "re-fetch order status from Shopify" action for cases where a webhook was lost despite Shopify's redelivery (rare, but `WebhookEvent.status = FAILED` rows should be actionable, not just visible).
- **Circuit breaker on WooCommerce write-back**: if a specific store's WooCommerce site is consistently timing out, stop hammering it (and burning worker prefetch slots) and surface a "this store is unreachable" status instead of retrying every message 5×.
- **Database read replica** for `AnalyticsService` once dashboard queries start measurably competing with checkout-path queries for connection pool slots.

## Scale-specific changes

- **Sharding/partitioning** `Order` and `InventoryLog` by `storeId` range or `createdAt` once table size makes the existing indexes insufficient — premature at MVP scale, real by ~1M orders/month.
- **Redis-backed idempotency cache** in front of the `WebhookEvent` Postgres lookup, since that lookup is on the hot path of every single webhook and a cache hit avoids a DB round-trip for the common "definitely new event" case too (a Bloom filter or simple TTL'd Redis SET works well here).
- **Per-merchant rate limiting** (currently global, IP-based via `ThrottlerModule`) — a high-volume merchant's legitimate traffic shouldn't be throttled by another merchant's burst on the same NAT'd IP, and conversely one merchant's runaway script shouldn't be invisible to the global limit.
- **Multi-region** read path for the dashboard (Analytics, Orders, Products are read-heavy and don't need to round-trip to a single primary region) once merchant geography spreads beyond one region.

## Security hardening

- Postgres Row-Level Security as a second tenant-isolation layer (see `deployment-guide.md`).
- Secrets manager integration + automated `ENCRYPTION_KEY` rotation runbook.
- Dependency scanning (Dependabot/Snyk) wired into the CI pipeline (`ci-cd.yml` currently runs lint/test/build but not a vulnerability scan).
- Penetration test before any Enterprise-tier sales motion that involves a security questionnaire.

## Developer experience

- Integration test suite hitting a real (containerized) Postgres + RabbitMQ rather than mocks, for the queue-consumer logic specifically — retry/DLQ behavior is exactly the kind of thing that's easy to get subtly wrong and hard to catch with unit tests alone.
- A seed script (`prisma/seed.ts`, not present in this blueprint) for spinning up a realistic demo merchant with mapped products and sample orders, for both local dev and sales demos.
