'use client';

import { useRouter } from 'next/navigation';
import { useStores } from '@/lib/store-context';
import { auth } from '@/lib/auth';

export function Topbar() {
  const { stores, selectedStoreId, setSelectedStoreId } = useStores();
  const router = useRouter();

  function handleLogout() {
    auth.clear();
    router.push('/login');
  }

  return (
    <header className="flex items-center justify-end gap-4 border-b border-line bg-white px-8 py-4">
      {stores.length > 0 && (
        <select
          value={selectedStoreId ?? ''}
          onChange={(e) => setSelectedStoreId(e.target.value)}
          className="rounded border border-line bg-paper px-3 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
          aria-label="Select store"
        >
          {stores.map((store) => (
            <option key={store.id} value={store.id}>
              {store.name}
            </option>
          ))}
        </select>
      )}
      <button onClick={handleLogout} className="text-sm text-ink-soft hover:text-ink">
        Log out
      </button>
    </header>
  );
}
