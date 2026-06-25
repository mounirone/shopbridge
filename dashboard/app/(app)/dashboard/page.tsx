'use client';

import { useEffect, useState } from 'react';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/Card';
import { RevenueChart } from '@/components/charts/RevenueChart';
import { useStores } from '@/lib/store-context';
import { api } from '@/lib/api';
import { formatCents, formatPercent } from '@/lib/utils';
import type { AnalyticsOverview, RevenuePoint } from '@/lib/types';

export default function DashboardPage() {
  const { selectedStoreId, stores, loading: storesLoading } = useStores();
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [series, setSeries] = useState<RevenuePoint[]>([]);

  useEffect(() => {
    if (!selectedStoreId) return;
    api.get<AnalyticsOverview>(`/analytics?storeId=${selectedStoreId}`).then(setOverview);
    api.get<RevenuePoint[]>(`/analytics/revenue-timeseries?storeId=${selectedStoreId}`).then(setSeries);
  }, [selectedStoreId]);

  if (!storesLoading && stores.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-line py-20 text-center">
        <p className="font-display text-lg font-medium text-ink">Add your first store</p>
        <p className="max-w-sm text-sm text-ink-soft">
          Create a store, then connect WooCommerce and Shopify to it from Settings to start syncing.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Revenue (30d)" value={formatCents(overview?.revenueCents)} />
        <Kpi label="Orders" value={overview?.orderCount?.toLocaleString() ?? '—'} />
        <Kpi label="Conversion" value={formatPercent(overview?.conversionRate)} />
        <Kpi
          label="Sync issues"
          value={overview ? String(overview.inventoryIssues + overview.syncFailures) : '—'}
          tone={overview && overview.inventoryIssues + overview.syncFailures > 0 ? 'amber' : undefined}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Revenue, last 30 days</CardTitle>
        </CardHeader>
        <CardBody>
          <RevenueChart data={series} />
        </CardBody>
      </Card>
    </div>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string; tone?: 'amber' }) {
  return (
    <Card>
      <CardBody className="flex flex-col gap-1">
        <span className="text-xs font-medium uppercase tracking-wide text-ink-soft">{label}</span>
        <span className={`font-display text-2xl font-medium ${tone === 'amber' ? 'text-flow-amber' : 'text-ink'}`}>{value}</span>
      </CardBody>
    </Card>
  );
}
