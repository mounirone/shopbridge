'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { StoreProvider } from '@/lib/store-context';
import { auth } from '@/lib/auth';
import { BridgeStripContainer } from './bridge-strip-container';

function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  useEffect(() => {
    if (!auth.isAuthenticated()) router.replace('/login');
  }, [router]);
  return <>{children}</>;
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate>
      <StoreProvider>
        <div className="flex min-h-screen">
          <Sidebar />
          <div className="flex flex-1 flex-col">
            <Topbar />
            <main className="flex-1 px-8 py-6">
              <div className="mb-6">
                <BridgeStripContainer />
              </div>
              {children}
            </main>
          </div>
        </div>
      </StoreProvider>
    </AuthGate>
  );
}
