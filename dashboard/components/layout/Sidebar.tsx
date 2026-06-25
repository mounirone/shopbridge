'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { BridgeMark } from './BridgeMark';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/products', label: 'Products' },
  { href: '/orders', label: 'Orders' },
  { href: '/inventory', label: 'Inventory' },
  { href: '/logs', label: 'Logs' },
  { href: '/billing', label: 'Billing' },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="flex h-screen w-56 flex-col bg-ink text-white/90">
      <div className="flex items-center gap-2 px-5 py-5">
        <BridgeMark />
        <span className="font-display text-base font-medium tracking-tight text-white">ShopBridge</span>
      </div>

      <nav className="flex flex-1 flex-col gap-0.5 px-3">
        {NAV_ITEMS.map((item) => {
          const active = pathname?.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'rounded px-3 py-2 text-sm transition-colors',
                active ? 'bg-white/10 text-white font-medium' : 'text-white/60 hover:bg-white/5 hover:text-white/90',
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="px-3 pb-5">
        <Link href="/settings" className="block rounded px-3 py-2 text-sm text-white/60 hover:bg-white/5 hover:text-white/90">
          Settings
        </Link>
      </div>
    </aside>
  );
}
