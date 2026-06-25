'use client';

import { useEffect, useState } from 'react';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/Card';
import { Table, Thead, Tbody, Tr, Th, Td, EmptyState } from '@/components/ui/Table';
import { Badge, statusToTone } from '@/components/ui/Badge';
import { useStores } from '@/lib/store-context';
import { api } from '@/lib/api';
import { formatDate, formatRelativeTime } from '@/lib/utils';
import type { InventoryLogEntry, SyncHealth } from '@/lib/types';

export default function InventoryPage() {
  const { selectedStoreId } = useStores();
  const [health, setHealth] = useState<SyncHealth | null>(null);
  const [diffs, setDiffs] = useState<InventoryLogEntry[]>([]);

  useEffect(() => {
    if (!selectedStoreId) return;
    api.get<SyncHealth>(`/inventory/health?storeId=${selectedStoreId}`).then(setHealth);
    api.get<InventoryLogEntry[]>(`/inventory/diffs?storeId=${selectedStoreId}`).then(setDiffs);
  }, [selectedStoreId]);

  const { tone, label } = statusToTone(health?.status ?? 'healthy');

  return (
    <div className="flex flex-col gap-6">
      <h2 className="font-display text-xl font-medium text-ink">Inventory</h2>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Status" value={<Badge tone={tone}>{label}</Badge>} />
        <Stat label="Events (24h)" value={health?.eventsLast24h ?? '—'} />
        <Stat label="Failures (24h)" value={health?.failuresLast24h ?? '—'} />
        <Stat label="Last sync" value={health?.lastSyncedAt ? formatRelativeTime(health.lastSyncedAt) : 'never'} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Stock differences needing attention</CardTitle>
        </CardHeader>
        <Table>
          <Thead>
            <tr>
              <Th>SKU</Th>
              <Th>Source</Th>
              <Th>New quantity</Th>
              <Th>Error</Th>
              <Th>Detected</Th>
            </tr>
          </Thead>
          <Tbody>
            {diffs.map((entry) => (
              <Tr key={entry.id}>
                <Td className="font-mono text-xs">{entry.sku}</Td>
                <Td className="text-ink-soft">{entry.source === 'SHOPIFY' ? 'Shopify → Woo' : 'Woo → Shopify'}</Td>
                <Td>{entry.newQty}</Td>
                <Td className="max-w-xs truncate text-flow-red">{entry.errorMessage ?? 'Write-back pending'}</Td>
                <Td className="text-ink-soft">{formatDate(entry.createdAt)}</Td>
              </Tr>
            ))}
          </Tbody>
        </Table>

        {diffs.length === 0 && (
          <EmptyState title="Everything's in sync" description="Stock write-backs that fail or stay pending will show up here so you can act on them." />
        )}
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <Card>
      <CardBody className="flex flex-col gap-1">
        <span className="text-xs font-medium uppercase tracking-wide text-ink-soft">{label}</span>
        <span className="font-display text-xl font-medium text-ink">{value}</span>
      </CardBody>
    </Card>
  );
}
