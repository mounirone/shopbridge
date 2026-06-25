'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Table, Thead, Tbody, Tr, Th, Td, EmptyState } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { useStores } from '@/lib/store-context';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import type { InventoryLogEntry } from '@/lib/types';

interface LogsResponse {
  items: InventoryLogEntry[];
  total: number;
  page: number;
  pageSize: number;
}

export default function LogsPage() {
  const { selectedStoreId } = useStores();
  const [data, setData] = useState<LogsResponse | null>(null);

  useEffect(() => {
    if (!selectedStoreId) return;
    api.get<LogsResponse>(`/inventory?storeId=${selectedStoreId}`).then(setData);
  }, [selectedStoreId]);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="font-display text-xl font-medium text-ink">Sync logs</h2>
        <p className="text-sm text-ink-soft">Every inventory write-back attempt between Shopify and WooCommerce.</p>
      </div>

      <Card>
        <Table>
          <Thead>
            <tr>
              <Th>Time</Th>
              <Th>SKU</Th>
              <Th>Direction</Th>
              <Th>Quantity</Th>
              <Th>Result</Th>
            </tr>
          </Thead>
          <Tbody>
            {data?.items.map((entry) => (
              <Tr key={entry.id}>
                <Td className="text-ink-soft">{formatDate(entry.createdAt)}</Td>
                <Td className="font-mono text-xs">{entry.sku}</Td>
                <Td>{entry.source === 'SHOPIFY' ? 'Shopify → Woo' : 'Woo → Shopify'}</Td>
                <Td>
                  {entry.previousQty ?? '—'} → {entry.newQty}
                </Td>
                <Td>
                  {entry.errorMessage ? (
                    <Badge tone="red">Failed</Badge>
                  ) : entry.appliedAt ? (
                    <Badge tone="green">Applied</Badge>
                  ) : (
                    <Badge tone="amber">Pending</Badge>
                  )}
                </Td>
              </Tr>
            ))}
          </Tbody>
        </Table>

        {data && data.items.length === 0 && (
          <EmptyState title="No sync activity yet" description="Inventory and order events will appear here as they happen." />
        )}
      </Card>
    </div>
  );
}
