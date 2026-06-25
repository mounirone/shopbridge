# Queue Architecture

ShopBridge uses RabbitMQ to decouple "a webhook arrived" from "the write-back to WooCommerce succeeded" — these two things have very different latency and failure characteristics, and coupling them would mean a slow/down WooCommerce site blocks Shopify webhook ingestion (which Shopify will eventually disable on repeated timeout).

## Topology

```
                         ┌─────────────────────────────┐
  Shopify webhook  ────► │  shopbridge.events (topic)  │
                         └──────────────┬───────────────┘
                                        │
                ┌───────────────────────┼───────────────────────┐
                │                       │                       │
        routing key:            routing key:            routing key:
     shopify.orders.*    shopify.inventory_levels.*   shopify.products.*
     shopify.refunds.*
                │                       │                       │
                ▼                       ▼                       ▼
        ┌───────────────┐      ┌─────────────────┐     ┌─────────────────┐
        │  orders.sync   │      │ inventory.sync   │     │ products.sync   │
        │  (queue)       │      │ (queue)          │     │ (queue)         │
        └───────┬────────┘      └────────┬─────────┘     └────────┬────────┘
                │ consumed by            │ consumed by            │ consumed by
                ▼                        ▼                        ▼
        OrderSyncConsumer        InventorySyncConsumer    ProductSyncConsumer
        (orders/worker process)  (inventory/worker)       (started inside the
                                                            webhook worker process)
```

Each queue is bound to the single topic exchange `shopbridge.events` with its own pattern, so a new consumer type (e.g. a future `shopify.app_uninstalled` handler) is just a new queue + binding, not a change to the publisher.

## Publish path

`WebhooksService.handleShopifyWebhook()` is the only producer. It:
1. Verifies the Shopify HMAC signature over the raw request body.
2. Checks `WebhookEvent` for `(storeId, shopifyEventId)` — if it already exists, the event is a Shopify retry; acknowledge and exit without re-publishing.
3. Inserts a new `WebhookEvent(status: RECEIVED)`.
4. Publishes `{ storeId, topic, payload }` to `shopbridge.events` with routing key `shopify.<topic-with-dots>` (e.g. `orders/paid` → `shopify.orders.paid`).
5. Updates the `WebhookEvent` to `status: QUEUED`.

Step 2's idempotency check happens **before** publishing — this is what makes Shopify's "at-least-once" webhook delivery safe to treat as effectively-once downstream.

## Consume path & retry policy

Every consumer (`OrderSyncConsumer`, `InventorySyncConsumer`, `ProductSyncConsumer`) follows the same shape:

```ts
channel.consume(queueName, async (msg) => {
  try {
    await handle(JSON.parse(msg.content));
    channel.ack(msg);
  } catch (err) {
    const attempts = (msg.properties.headers['x-attempts'] ?? 0) + 1;
    if (attempts >= MAX_ATTEMPTS) {
      channel.nack(msg, false, false); // → dead-letter exchange
    } else {
      channel.nack(msg, false, true);  // → requeue
    }
  }
});
```

- `prefetch(10)` caps in-flight messages per consumer so one slow WooCommerce site doesn't starve other merchants' events from being picked up by the same worker process.
- `MAX_ATTEMPTS = 5` per queue. After that, the message dead-letters to `shopbridge.events.dlx` rather than retrying forever — a permanently-broken Woo credential shouldn't spin a worker indefinitely.
- Dead-lettered messages are inspectable via any standard RabbitMQ management tooling (queue `*.dlq`, bound to the `.dlx` exchange) — re-publishing from the DLQ after a merchant fixes their credentials is a manual ops action in this version; an automated "retry from DLQ" button is a natural Phase 2 dashboard feature (see `production-roadmap.md`).

## Why a single topic exchange instead of one exchange per concern

A single exchange with routing-key-based fan-out means **the publisher never needs to know which consumers exist** — `WebhooksService` doesn't import or reference `OrderSyncConsumer`. Adding a new downstream concern is purely additive (new queue + binding pattern), which matters a lot here since order-sync, inventory-sync, and product-sync are deployed as separate worker processes (`npm run worker:orders`, `worker:inventory`, `worker:webhooks` — see `package.json`) that can scale independently.

## Worker processes vs. the API process

The HTTP API (`main.ts`) never consumes from these queues directly — it only publishes (via `WebhooksController`). Consumers run in dedicated processes:

| Process | Entry point | Starts |
|---|---|---|
| API | `dist/main.js` | NestJS HTTP server |
| Orders worker | `dist/queue/order-sync-consumer.main.js` | `OrderSyncConsumer` |
| Inventory worker | `dist/queue/inventory-consumer.main.js` | `InventorySyncConsumer` |
| Webhook/product worker | `dist/queue/webhook-consumer.main.js` | `ProductSyncConsumer` |

This split is what `docker-compose.yml` and the Kubernetes manifests in `deployment-guide.md` deploy as separate containers/pods, scaled on independent HPA targets (orders volume tends to spike with flash sales; inventory volume is steadier).
