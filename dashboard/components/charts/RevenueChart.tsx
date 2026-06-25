'use client';

import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import type { RevenuePoint } from '@/lib/types';
import { formatCents } from '@/lib/utils';

export function RevenueChart({ data }: { data: RevenuePoint[] }) {
  if (data.length === 0) {
    return <div className="flex h-64 items-center justify-center text-sm text-ink-soft">No revenue yet in this period.</div>;
  }

  const formatted = data.map((d) => ({
    day: new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(d.day)),
    revenue: d.revenue_cents / 100,
  }));

  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={formatted} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#E4E4E0" vertical={false} />
        <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#5B6270' }} axisLine={{ stroke: '#E4E4E0' }} tickLine={false} />
        <YAxis
          tick={{ fontSize: 11, fill: '#5B6270' }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `$${v}`}
          width={48}
        />
        <Tooltip
          formatter={(value: number) => formatCents(value * 100)}
          contentStyle={{ borderRadius: 6, borderColor: '#E4E4E0', fontSize: 13 }}
        />
        <Line type="monotone" dataKey="revenue" stroke="#3454D1" strokeWidth={2} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
