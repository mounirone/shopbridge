# ShopBridge

Use WooCommerce as your storefront and Shopify Checkout as your payment engine.

ShopBridge is three pieces working together:

1. **`wordpress-plugin/`** — the ShopBridge Connector plugin. Installed on a merchant's WordPress site, it syncs the product catalog up to ShopBridge and hands off checkout to Shopify at the moment of order placement.
2. **`backend/`** — the NestJS/PostgreSQL/RabbitMQ control plane. Owns merchant accounts, billing, product mapping, checkout creation, and the bidirectional sync between Shopify and WooCommerce.
3. **`dashboard/`** — the Next.js merchant dashboard. Connect stores, review product mappings, watch orders and inventory sync, manage billing.

Start with **[`ARCHITECTURE.md`](ARCHITECTURE.md)** for the system diagram and the core transaction flow — it's the fastest way to understand how the three pieces fit together before diving into any one of them.

## Quickstart (local development)

```bash
git clone <repo>
cd shopbridge

cp backend/.env.example backend/.env       # fill in at least DATABASE_URL, JWT secrets, ENCRYPTION_KEY
cp dashboard/.env.example dashboard/.env.local

docker compose up -d postgres redis rabbitmq

cd backend
npm install
npx prisma migrate deploy
npm run start:dev          # API on :3000

# in separate terminals:
npm run worker:orders
npm run worker:inventory
npm run worker:webhooks

cd ../dashboard
npm install
npm run dev                # dashboard on :3000 (set a different port if running alongside the API)
```

For the WordPress plugin, symlink or copy `wordpress-plugin/shopbridge-connector/` into a local WordPress install's `wp-content/plugins/` directory and activate it from WP admin.

For a fully containerized stack instead, see `docker compose up -d` using the root `docker-compose.yml` — covers all seven services (Postgres, Redis, RabbitMQ, API, three workers, dashboard) in one command.

## Documentation map

| Doc | What's in it |
|---|---|
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | System diagram, core transaction flow, multi-tenancy & idempotency model |
| [`docs/database-schema.md`](docs/database-schema.md) | Schema rationale (companion to `backend/prisma/schema.prisma`) |
| [`docs/api-specification.md`](docs/api-specification.md) | Endpoint inventory + auth model (full spec auto-generated at `/docs`) |
| [`docs/queue-architecture.md`](docs/queue-architecture.md) | RabbitMQ topology, retry/DLQ policy |
| [`docs/shopify-integration-flow.md`](docs/shopify-integration-flow.md) | OAuth install, checkout, webhooks |
| [`docs/woocommerce-integration-flow.md`](docs/woocommerce-integration-flow.md) | Plugin sync mechanics, write-back direction |
| [`docs/deployment-guide.md`](docs/deployment-guide.md) | VPS → Swarm → Kubernetes deployment paths |
| [`docs/mvp-roadmap.md`](docs/mvp-roadmap.md) | What's built here vs. what blocks a first real merchant |
| [`docs/production-roadmap.md`](docs/production-roadmap.md) | Scaling, observability, reliability investments |
| [`docs/monetization-strategy.md`](docs/monetization-strategy.md) | Pricing rationale and enforcement mechanics |

## Status

This is a complete, working blueprint covering the full core transaction loop — not a finished product. See `docs/mvp-roadmap.md` for the specific, prioritized list of what stands between this and a first paying customer (email delivery and password reset are the two biggest gaps).
