'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Table, Thead, Tbody, Tr, Th, Td, EmptyState } from '@/components/ui/Table';
import { Badge, statusToTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useStores } from '@/lib/store-context';
import { api } from '@/lib/api';
import { formatCents } from '@/lib/utils';
import type { Product, MappingStatus } from '@/lib/types';

/** A simple product has one mapping; a variable product has one per variant — surface the worst case. */
function aggregateMappingStatus(mappings: Product['mappings']): MappingStatus {
  if (mappings.length === 0) return 'UNMAPPED';
  if (mappings.some((m) => m.status === 'CONFLICT')) return 'CONFLICT';
  if (mappings.some((m) => m.status === 'UNMAPPED')) return 'UNMAPPED';
  return 'MAPPED';
}

export default function ProductsPage() {
  const { selectedStoreId } = useStores();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  function load() {
    if (!selectedStoreId) return;
    setLoading(true);
    api
      .get<Product[]>(`/products?storeId=${selectedStoreId}`)
      .then(setProducts)
      .finally(() => setLoading(false));
  }

  useEffect(load, [selectedStoreId]);

  async function handleAutoMap(productId: string) {
    if (!selectedStoreId) return;
    await api.post(`/products/${productId}/auto-map?storeId=${selectedStoreId}`);
    load();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl font-medium text-ink">Products</h2>
        <p className="text-sm text-ink-soft">Matched by SKU automatically — review anything flagged below.</p>
      </div>

      <Card>
        <Table>
          <Thead>
            <tr>
              <Th>Product</Th>
              <Th>SKU</Th>
              <Th>Price</Th>
              <Th>Stock</Th>
              <Th>Shopify mapping</Th>
              <Th />
            </tr>
          </Thead>
          <Tbody>
            {products.map((product) => {
              const aggregateStatus = aggregateMappingStatus(product.mappings);
              const { tone, label } = statusToTone(aggregateStatus);
              return (
                <Tr key={product.id}>
                  <Td className="flex items-center gap-3">
                    {product.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={product.imageUrl} alt="" className="h-8 w-8 rounded object-cover" />
                    ) : (
                      <div className="h-8 w-8 rounded bg-paper" />
                    )}
                    <span className="font-medium">{product.name}</span>
                  </Td>
                  <Td className="font-mono text-xs text-ink-soft">{product.sku ?? '—'}</Td>
                  <Td>{formatCents(product.priceCents)}</Td>
                  <Td>{product.stockQuantity ?? '—'}</Td>
                  <Td>
                    <Badge tone={tone}>{label}</Badge>
                  </Td>
                  <Td>
                    {aggregateStatus !== 'MAPPED' && (
                      <Button variant="secondary" size="sm" onClick={() => handleAutoMap(product.id)}>
                        Try auto-map
                      </Button>
                    )}
                  </Td>
                </Tr>
              );
            })}
          </Tbody>
        </Table>

        {!loading && products.length === 0 && (
          <EmptyState
            title="No products synced yet"
            description="Products appear here once the WordPress plugin pushes your catalog, or after the next scheduled sync."
          />
        )}
      </Card>
    </div>
  );
}
