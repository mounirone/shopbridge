export interface Store {
  id: string;
  name: string;
  status: 'PENDING' | 'ACTIVE' | 'DISCONNECTED';
  wooStore?: { siteUrl: string; lastHeartbeatAt: string | null; lastSyncedAt: string | null; syncProducts: boolean; syncInventory: boolean; syncOrders: boolean } | null;
  shopifyStore?: { shopDomain: string } | null;
}

export interface AnalyticsOverview {
  range: { from: string; to: string };
  revenueCents: number;
  orderCount: number;
  paidOrderCount: number;
  conversionRate: number;
  inventoryIssues: number;
  syncFailures: number;
}

export interface RevenuePoint {
  day: string;
  revenue_cents: number;
  order_count: number;
}

export type OrderStatus =
  | 'AWAITING_PAYMENT'
  | 'PENDING'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REFUNDED'
  | 'PARTIALLY_REFUNDED'
  | 'FAILED';

export interface Order {
  id: string;
  wooOrderId: number;
  shopifyOrderName: string | null;
  status: OrderStatus;
  currency: string;
  totalCents: number;
  customerEmail: string | null;
  customerName: string | null;
  createdAt: string;
}

export type MappingStatus = 'MAPPED' | 'CONFLICT' | 'UNMAPPED';

export interface ProductMapping {
  id: string;
  variantId: string | null;
  status: MappingStatus;
  shopifyVariantId: string | null;
}

export interface Product {
  id: string;
  wooProductId: number;
  sku: string | null;
  name: string;
  priceCents: number | null;
  stockQuantity: number | null;
  imageUrl: string | null;
  mappings: ProductMapping[];
}

export interface InventoryLogEntry {
  id: string;
  sku: string;
  source: 'SHOPIFY' | 'WOOCOMMERCE';
  previousQty: number | null;
  newQty: number;
  reason: string;
  appliedAt: string | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface SyncHealth {
  lastHeartbeatAt: string | null;
  lastSyncedAt: string | null;
  syncEnabled: boolean;
  eventsLast24h: number;
  failuresLast24h: number;
  pendingWriteBacks: number;
  status: 'healthy' | 'degraded' | 'attention';
}
