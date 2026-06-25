# API Specification

The authoritative, always-current API reference is the live Swagger UI served at `{API_BASE_URL}/docs` (wired in `main.ts` via `@nestjs/swagger`, generated directly from controller decorators — it cannot drift out of sync with the code the way a hand-written spec can). This document is a navigable index plus the auth model, which the auto-generated UI doesn't explain on its own.

A hand-authored `openapi.yaml` covering the three endpoints external integrators most need (checkout creation, the Shopify webhook receiver, and product sync) is included alongside this file as a stable reference for anyone integrating without running the server.

## Authentication

All endpoints live under `/v1`. Three auth schemes are in play:

| Scheme | Header | Used for |
|---|---|---|
| Bearer JWT | `Authorization: Bearer <token>` | Dashboard → backend (human user sessions) |
| Store API key | `X-ShopBridge-Api-Key: <key>` | WordPress plugin → backend |
| None (`@Public()` + signature verification) | varies | Shopify webhooks (HMAC), Shopify/Stripe OAuth callbacks |

Routes are JWT-protected **by default** (`JwtAuthGuard` is registered globally in `main.ts`); anything else must explicitly opt out with `@Public()` and layer its own verification (`ApiKeyGuard`, HMAC check, etc.) — there is no "forgot to add auth" failure mode here, only "forgot to add `@Public()`" which fails closed.

## Endpoint groups

### Auth (`/auth`) — public
`POST /register` · `POST /login` · `POST /refresh` · `POST /logout` · `GET /google` · `GET /google/callback`

### Merchant (`/merchant`) — JWT
`GET /me` · `PATCH /me` · `GET /members` · `POST /members` · `DELETE /members/:id` · `GET /stores` · `POST /stores` · `POST /stores/:id/regenerate-key` · `DELETE /stores/:id`

### WooCommerce (`/woocommerce`) — JWT except heartbeat
`POST /connect` (JWT) · `PATCH /stores/:id/settings` (JWT) · `DELETE /stores/:id` (JWT) · `POST /heartbeat` (store API key)

### Shopify (`/shopify`) — mixed
`GET /connect` (JWT, returns authorize URL) · `GET /callback` (public, OAuth redirect target)

### Products (`/products`) — mixed
`POST /sync` (store API key — plugin pushes catalog) · `GET /` (JWT) · `POST /:id/auto-map` (JWT) · `POST /manual-map` (JWT)

### Checkout (`/checkout`) — store API key
`POST /create` — the core transaction endpoint; see `ARCHITECTURE.md` for the full request lifecycle.

### Webhooks (`/webhooks`) — public + HMAC
`POST /shopify` — single endpoint for all subscribed topics, see `shopify-integration-flow.md`.

### Inventory (`/inventory`) — JWT
`GET /` (paginated log) · `GET /diffs` · `GET /health`

### Orders (`/orders`) — JWT
`GET /` (paginated, filterable by `status`) · `GET /:id`

### Analytics (`/analytics`) — JWT
`GET /` (overview) · `GET /revenue-timeseries`

### Billing (`/billing`) — mixed
`GET /plans` (public-ish, JWT not required) · `POST /checkout-session` (JWT) · `POST /portal-session` (JWT) · `POST /webhook` (public, Stripe signature verified)

## Response envelope

Every successful response is wrapped by `TransformInterceptor`:

```json
{ "data": { /* actual payload */ } }
```

Errors are normalized by `HttpExceptionFilter` to:

```json
{ "statusCode": 400, "message": "Human-readable message", "error": "Bad Request" }
```

Client SDKs (including the dashboard's `lib/api.ts`) should unwrap `.data` on success and surface `.message` on failure — this is consistent across every endpoint, so there's exactly one place to handle it.

## Rate limiting

A global baseline of 120 requests/minute per IP is enforced via `ThrottlerModule` (`app.module.ts`). `/auth/login` and `/checkout/create` are natural candidates for a tighter per-route `@Throttle()` override in a production deployment (not yet added in this blueprint) — see `production-roadmap.md`.
