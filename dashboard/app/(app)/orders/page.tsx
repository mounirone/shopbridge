'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Table, Thead, Tbody, Tr, Th, Td, EmptyState } from '@/components/ui/Table';
import { Badge, statusToTone } from '@/components/ui/Badge';
import { useStores } from '@/lib/store-context';
import { api } from '@/lib/api';
import { formatCents, formatDate } from '@/lib/utils';
import type { Order } from '@/lib/types';

interface OrdersResponse {
  items: Order[];
  total: number;
  page: number;
  pageSize: number;
}

export default function OrdersPage() {
  const { selectedStoreId } = useStores();
  const [data, setData] = useState<OrdersResponse | null>(null);
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!selectedStoreId) return;
    api.get<OrdersResponse>(`/orders?storeId=${selectedStoreId}&page=${page}`).then(setData);
  }, [selectedStoreId, page]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-display text-xl font-medium text-ink">Orders</h2>

      <Card>
        <Table>
          <Thead>
            <tr>
              <Th>Order</Th>
              <Th>Shopify order</Th>
              <Th>Customer</Th>
              <Th>Status</Th>
              <Th>Total</Th>
              <Th>Placed</Th>
            </tr>
          </Thead>
          <Tbody>
            {data?.items.map((order) => {
              const { tone, label } = statusToTone(order.status);
              return (
                <Tr key={order.id}>
                  <Td className="font-mono text-xs">#{order.wooOrderId}</Td>
                  <Td className="font-mono text-xs text-ink-soft">{order.shopifyOrderName ?? '—'}</Td>
                  <Td>{order.customerName ?? order.customerEmail ?? '—'}</Td>
                  <Td>
                    <Badge tone={tone}>{label}</Badge>
                  </Td>
                  <Td>{formatCents(order.totalCents, order.currency)}</Td>
                  <Td className="text-ink-soft">{formatDate(order.createdAt)}</Td>
                </Tr>
              );
            })}
          </Tbody>
        </Table>

        {data && data.items.length === 0 && (
          <EmptyState title="No orders yet" description="Orders placed through ShopBridge checkout will show up here." />
        )}
      </Card>

      {data && data.total > data.pageSize && (
        <div className="flex items-center justify-between text-sm text-ink-soft">
          <span>
            Page {data.page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="disabled:opacity-40">
              Previous
            </button>
            <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="disabled:opacity-40">
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
