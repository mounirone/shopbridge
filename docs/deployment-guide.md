# Deployment Guide

ShopBridge has four deployable processes (API, orders worker, inventory worker, webhook/product worker — see `queue-architecture.md`) plus three stateful dependencies (Postgres, Redis, RabbitMQ) and the Next.js dashboard. This guide covers three deployment shapes, roughly in order of operational maturity.

## Option A — Single VPS (docker-compose)

Good for: MVP launch, <500 merchants, a single engineer operating it.

```bash
git clone <repo>
cd shopbridge
cp backend/.env.example backend/.env   # fill in secrets
docker compose up -d
docker compose exec backend npx prisma migrate deploy
```

See the root `docker-compose.yml` — it runs `postgres`, `redis`, `rabbitmq`, `backend` (API), `orders-worker`, `inventory-worker`, `webhook-worker`, and `dashboard` as named services on one Docker network, with Postgres/Redis/RabbitMQ data on named volumes.

**Operational notes:**
- Put a reverse proxy (Caddy or nginx) in front for TLS termination; Caddy's automatic Let's Encrypt makes this a ~10-line Caddyfile.
- Back up the `postgres-data` volume nightly (`pg_dump` to off-box storage) — this is the only data that isn't reconstructible from Shopify/WooCommerce.
- This shape has a single point of failure on every tier. Acceptable for MVP; not for a paid-SLA product.

## Option B — Docker Swarm

Good for: scaling past one box without adopting Kubernetes's complexity, small ops team.

- Same images as Option A, deployed via `docker stack deploy -c docker-compose.yml shopbridge` after adding `deploy.replicas` to the compose file's `backend` and `*-worker` services.
- Swarm's built-in routing mesh handles load-balancing the API across replicas; workers scale independently by service (orders-worker often needs more replicas than inventory-worker under flash-sale load).
- Postgres/RabbitMQ should move to managed services at this stage (e.g. RDS, CloudAMQP) rather than running in Swarm — stateful services in Swarm are operationally rough (volume affinity, backup orchestration).

## Option C — Kubernetes

Good for: >2,000 merchants, multiple engineers, need for per-tenant resource isolation or multi-region.

Suggested manifest shape (not included in full — this is architecture guidance, not a complete Helm chart):

```
shopbridge/
├── api-deployment.yaml          # HPA on CPU + request latency
├── orders-worker-deployment.yaml # HPA on queue depth (KEDA + RabbitMQ scaler)
├── inventory-worker-deployment.yaml
├── webhook-worker-deployment.yaml
├── dashboard-deployment.yaml
├── ingress.yaml                 # TLS via cert-manager
└── configmap + secrets          # one Secret per credential class, not one giant Secret
```

- **Scale workers on queue depth, not CPU.** A consumer process sitting at low CPU while its queue backs up (e.g. WooCommerce sites timing out) is the actual signal that matters — KEDA's RabbitMQ scaler reads queue depth directly.
- **Postgres**: managed (RDS/Cloud SQL) at this scale, with read replicas for the Analytics module's heavier queries once that becomes a bottleneck.
- **Secrets**: use your cluster's external-secrets operator pointed at a real secrets manager (AWS Secrets Manager / GCP Secret Manager) rather than committing `Secret` manifests — `ENCRYPTION_KEY` rotation in particular needs a re-encryption migration plan, see below.

## Database migrations

`npx prisma migrate deploy` is the production migration command (never `migrate dev` outside a developer's machine). Run it as a pre-deploy step (Kubernetes Job / Swarm one-off `docker run`) before rolling the API deployment, since the API process will fail health checks against a schema it doesn't expect.

## Secrets that need special handling

| Secret | Rotation consideration |
|---|---|
| `ENCRYPTION_KEY` | Rotating requires decrypting every `*Enc` column with the old key and re-encrypting with the new one in a single migration — plan a maintenance window, this isn't a hot-swap. |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | Rotating invalidates all active sessions immediately — fine for a security incident response, disruptive otherwise. |
| `SHOPIFY_API_SECRET` | Changing this requires re-registering in the Shopify Partner Dashboard; webhook HMACs signed with the old secret will fail verification until updated everywhere simultaneously. |
| `STRIPE_WEBHOOK_SECRET` | Per-endpoint in Stripe's dashboard; safe to rotate independently of other secrets. |

## Monitoring

See `production-roadmap.md` for the planned Sentry + Prometheus + Grafana setup. At MVP stage, `docker compose logs -f` plus the dashboard's own Logs page (backed by `InventoryLog`/`WebhookEvent`) covers the most common "is sync working" question without standing up a full observability stack first.

## Defense-in-depth: Postgres Row-Level Security

Tenant isolation currently happens entirely in the Prisma query layer (every service scopes by `merchantId`). For a stricter posture once you have customers asking about SOC 2, enabling Postgres RLS policies keyed on a `current_setting('app.merchant_id')` session variable (set per-request via Prisma middleware) adds a second enforcement layer that holds even if an application-layer `where` clause is ever missed in a future PR. Not implemented in this blueprint — flagged here as the highest-value next security investment.
