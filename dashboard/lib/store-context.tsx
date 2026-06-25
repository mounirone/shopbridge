'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { api } from './api';
import type { Store } from './types';

interface StoreContextValue {
  stores: Store[];
  selectedStoreId: string | null;
  setSelectedStoreId: (id: string) => void;
  loading: boolean;
  refresh: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [stores, setStores] = useState<Store[]>([]);
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchStores = () => {
    setLoading(true);
    api
      .get<Store[]>('/merchant/stores')
      .then((data) => {
        setStores(data);
        setSelectedStoreId((current) => current ?? data[0]?.id ?? null);
      })
      .finally(() => setLoading(false));
  };

  useEffect(fetchStores, []);

  return (
    <StoreContext.Provider value={{ stores, selectedStoreId, setSelectedStoreId, loading, refresh: fetchStores }}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStores() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStores must be used within a StoreProvider');
  return ctx;
}
