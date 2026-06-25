'use client';

import { useEffect, useState } from 'react';
import { BridgeStrip } from '@/components/layout/BridgeStrip';
import { useStores } from '@/lib/store-context';
import { api } from '@/lib/api';
import { formatRelativeTime } from '@/lib/utils';
import type { SyncHealth } from '@/lib/types';

export function BridgeStripContainer() {
  const { selectedStoreId, stores } = useStores();
  const [health, setHealth] = useState<SyncHealth | null>(null);

  useEffect(() => {
    if (!selectedStoreId) return;
    api.get<SyncHealth>(`/inventory/health?storeId=${selectedStoreId}`).then(setHealth).catch(() => setHealth(null));
  }, [selectedStoreId]);

  const store = stores.find((s) => s.id === selectedStoreId);
  const status = !store?.shopifyStore || !store?.wooStore ? 'unconfigured' : health?.status ?? 'healthy';

  return <BridgeStrip status={status} lastSyncedAt={health?.lastSyncedAt ? formatRelativeTime(health.lastSyncedAt) : undefined} />;
}
