import { cn } from '@/lib/utils';

type Tone = 'green' | 'amber' | 'red' | 'neutral';

const TONE_CLASSES: Record<Tone, string> = {
  green: 'bg-flow-green-soft text-flow-green',
  amber: 'bg-flow-amber-soft text-flow-amber',
  red: 'bg-flow-red-soft text-flow-red',
  neutral: 'bg-black/5 text-ink-soft',
};

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium', TONE_CLASSES[tone])}>
      {children}
    </span>
  );
}

/** Maps the domain-specific status enums used across pages to a Badge tone + label, in one place. */
export function statusToTone(status: string): { tone: Tone; label: string } {
  const map: Record<string, { tone: Tone; label: string }> = {
    MAPPED: { tone: 'green', label: 'Mapped' },
    CONFLICT: { tone: 'amber', label: 'Needs review' },
    UNMAPPED: { tone: 'neutral', label: 'Unmapped' },
    COMPLETED: { tone: 'green', label: 'Completed' },
    PROCESSING: { tone: 'green', label: 'Processing' },
    PENDING: { tone: 'amber', label: 'Pending' },
    AWAITING_PAYMENT: { tone: 'amber', label: 'Awaiting payment' },
    CANCELLED: { tone: 'neutral', label: 'Cancelled' },
    REFUNDED: { tone: 'neutral', label: 'Refunded' },
    PARTIALLY_REFUNDED: { tone: 'amber', label: 'Partially refunded' },
    FAILED: { tone: 'red', label: 'Failed' },
    healthy: { tone: 'green', label: 'Healthy' },
    degraded: { tone: 'amber', label: 'Degraded' },
    attention: { tone: 'red', label: 'Needs attention' },
    ACTIVE: { tone: 'green', label: 'Active' },
    DISCONNECTED: { tone: 'neutral', label: 'Disconnected' },
    PENDING_STORE: { tone: 'amber', label: 'Pending' },
  };
  return map[status] ?? { tone: 'neutral', label: status };
}
