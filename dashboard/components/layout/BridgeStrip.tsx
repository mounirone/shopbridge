import { cn } from '@/lib/utils';

type BridgeStatus = 'healthy' | 'degraded' | 'attention' | 'unconfigured';

const STATUS_COPY: Record<BridgeStatus, string> = {
  healthy: 'Syncing normally',
  degraded: 'Some events are retrying',
  attention: 'Sync needs attention',
  unconfigured: 'Not connected yet',
};

const STATUS_COLOR: Record<BridgeStatus, string> = {
  healthy: '#1F9D6F',
  degraded: '#C77F1A',
  attention: '#C23B3B',
  unconfigured: '#9AA0AC',
};

/**
 * This is the page's signature element and its most load-bearing one:
 * the product is literally a bridge between two systems, so the status
 * indicator IS that bridge, not a decorative abstraction of it. The
 * flow-line dash animation only plays when status is "healthy" — a
 * frozen line is itself the signal that something stopped moving.
 */
export function BridgeStrip({ status, lastSyncedAt }: { status: BridgeStatus; lastSyncedAt?: string }) {
  const color = STATUS_COLOR[status];

  return (
    <div className="flex items-center gap-4 rounded-lg border border-line bg-white px-5 py-3.5">
      <svg width="100%" height="28" viewBox="0 0 320 28" className="max-w-[280px]" role="img" aria-label={`Sync status: ${STATUS_COPY[status]}`}>
        <Node x={10} label="Woo" color={color} />
        <Line x1={28} x2={148} color={color} animated={status === 'healthy'} />
        <Node x={160} label="Bridge" color={color} center />
        <Line x1={196} x2={300} color={color} animated={status === 'healthy'} />
        <Node x={310} label="Shop" color={color} align="end" />
      </svg>

      <div className="flex flex-col">
        <span className="text-sm font-medium text-ink">{STATUS_COPY[status]}</span>
        {lastSyncedAt && <span className="text-xs text-ink-soft">Last event {lastSyncedAt}</span>}
      </div>
    </div>
  );
}

function Node({ x, label, color, center, align }: { x: number; label: string; color: string; center?: boolean; align?: 'start' | 'end' }) {
  return (
    <g>
      <circle cx={x} cy={14} r={center ? 7 : 5} fill={center ? color : 'white'} stroke={color} strokeWidth={2} />
      <text
        x={x}
        y={26}
        fontSize={9}
        fontFamily="var(--font-mono)"
        textAnchor={align === 'end' ? 'end' : align === 'start' ? 'start' : 'middle'}
        fill="#5B6270"
      >
        {label}
      </text>
    </g>
  );
}

function Line({ x1, x2, color, animated }: { x1: number; x2: number; color: string; animated: boolean }) {
  return (
    <line
      x1={x1}
      y1={14}
      x2={x2}
      y2={14}
      stroke={color}
      strokeWidth={2}
      strokeDasharray="6 6"
      className={cn(animated && 'animate-flowdash')}
    />
  );
}
