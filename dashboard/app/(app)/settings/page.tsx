'use client';

import { useState } from 'react';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/Card';
import { Field } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useStores } from '@/lib/store-context';
import { api } from '@/lib/api';

export default function SettingsPage() {
  const { stores, selectedStoreId, refresh } = useStores();
  const selectedStore = stores.find((s) => s.id === selectedStoreId);

  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <h2 className="font-display text-xl font-medium text-ink">Settings</h2>

      <CreateStoreCard onCreated={refresh} />

      {selectedStore && (
        <>
          <ConnectWooCommerceCard storeId={selectedStore.id} connected={!!selectedStore.wooStore} onConnected={refresh} />
          <ConnectShopifyCard storeId={selectedStore.id} connected={!!selectedStore.shopifyStore} />
        </>
      )}
    </div>
  );
}

function CreateStoreCard({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [issued, setIssued] = useState<{ apiKey: string; apiSecret: string } | null>(null);

  async function handleCreate() {
    setCreating(true);
    try {
      const result = await api.post<{ apiKey: string; apiSecret: string }>('/merchant/stores', { name });
      setIssued(result);
      setName('');
      onCreated();
    } finally {
      setCreating(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Add a store</CardTitle>
      </CardHeader>
      <CardBody className="flex flex-col gap-4">
        {issued ? (
          <div className="rounded border border-flow-amber-soft bg-flow-amber-soft p-4">
            <p className="mb-2 text-sm font-medium text-ink">
              Copy this API key into the WordPress plugin now — it won&apos;t be shown again.
            </p>
            <p className="font-mono text-xs">API key: {issued.apiKey}</p>
            <p className="font-mono text-xs">API secret: {issued.apiSecret}</p>
            <Button variant="secondary" size="sm" className="mt-3" onClick={() => setIssued(null)}>
              Done
            </Button>
          </div>
        ) : (
          <div className="flex items-end gap-3">
            <div className="flex-1">
              <Field label="Store name" value={name} onChange={(e) => setName(e.target.value)} placeholder="My WooCommerce Store" />
            </div>
            <Button onClick={handleCreate} disabled={!name || creating}>
              {creating ? 'Creating…' : 'Create store'}
            </Button>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

function ConnectWooCommerceCard({ storeId, connected, onConnected }: { storeId: string; connected: boolean; onConnected: () => void }) {
  const [form, setForm] = useState({ siteUrl: '', consumerKey: '', consumerSecret: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    setSubmitting(true);
    setError(null);
    try {
      await api.post('/woocommerce/connect', { storeId, ...form });
      onConnected();
    } catch (err: any) {
      setError(err.message ?? 'Could not connect to WooCommerce.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>WooCommerce</CardTitle>
        {connected && <Badge tone="green">Connected</Badge>}
      </CardHeader>
      <CardBody className="flex flex-col gap-4">
        <p className="text-sm text-ink-soft">
          Find these under WooCommerce → Settings → Advanced → REST API in your WordPress admin.
        </p>
        <Field label="Site URL" placeholder="https://mystore.com" value={form.siteUrl} onChange={(e) => setForm({ ...form, siteUrl: e.target.value })} />
        <Field label="Consumer key" value={form.consumerKey} onChange={(e) => setForm({ ...form, consumerKey: e.target.value })} />
        <Field
          label="Consumer secret"
          type="password"
          value={form.consumerSecret}
          onChange={(e) => setForm({ ...form, consumerSecret: e.target.value })}
        />
        {error && <p className="text-sm text-flow-red">{error}</p>}
        <Button onClick={handleSubmit} disabled={submitting} className="self-start">
          {submitting ? 'Connecting…' : connected ? 'Update connection' : 'Connect WooCommerce'}
        </Button>
      </CardBody>
    </Card>
  );
}

function ConnectShopifyCard({ storeId, connected }: { storeId: string; connected: boolean }) {
  const [shopDomain, setShopDomain] = useState('');
  const [connecting, setConnecting] = useState(false);

  async function handleConnect() {
    setConnecting(true);
    try {
      const result = await api.get<{ authorizeUrl: string }>(
        `/shopify/connect?storeId=${storeId}&shopDomain=${encodeURIComponent(shopDomain)}`,
      );
      window.location.href = result.authorizeUrl;
    } finally {
      setConnecting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Shopify</CardTitle>
        {connected && <Badge tone="green">Connected</Badge>}
      </CardHeader>
      <CardBody className="flex flex-col gap-4">
        <p className="text-sm text-ink-soft">You&apos;ll be sent to Shopify to approve access, then back here automatically.</p>
        <Field label="Shopify domain" placeholder="your-store.myshopify.com" value={shopDomain} onChange={(e) => setShopDomain(e.target.value)} />
        <Button onClick={handleConnect} disabled={!shopDomain || connecting} className="self-start">
          {connecting ? 'Redirecting…' : connected ? 'Reconnect Shopify' : 'Connect Shopify'}
        </Button>
      </CardBody>
    </Card>
  );
}
