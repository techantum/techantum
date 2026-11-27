'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import AdminButton from '@/components/admin/AdminButton';
import { EmptyRecords, FilterBar, FilterSearch, FilterSelect, useListFilters } from '@/components/admin/ListFilters';
import { CcBadge, CcShell, Panel, Td, Th, money, pct } from '@/components/admin/cost-center/ui';
import { STATUS_LABELS } from '@/lib/cost-center/types';

function EstimatesContent() {
  const router = useRouter();
  const search = useSearchParams();
  const filters = useListFilters({ q: '', status: search?.get('status') || '' });
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    const params = new URLSearchParams({
      page: String(filters.applied.page || 1),
      pageSize: '25',
    });
    if (filters.applied.q) params.set('q', filters.applied.q);
    if (filters.applied.status) params.set('status', filters.applied.status);
    fetch(`/api/admin/cost-center/estimates?${params}`)
      .then((r) => r.json())
      .then((body) => {
        setRows(body.rows || []);
        setTotal(body.total || 0);
      });
  }, [filters.applied]);

  const duplicate = async (id: string) => {
    setBusy(id);
    await fetch(`/api/admin/cost-center/estimates/${id}/duplicate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    setBusy('');
    router.push(`/admin/cost-center/calculator?from=${id}`);
  };

  const archive = async (id: string) => {
    setBusy(id);
    await fetch(`/api/admin/cost-center/estimates/${id}`, { method: 'DELETE' });
    setBusy('');
    filters.search();
  };

  return (
    <CcShell>
      <AdminPageHeader
        title="Estimates"
        description="Saved internal costing records. New estimates are created from Cost Calculator only."
        action={
          <Link href="/admin/cost-center/calculator">
            <AdminButton>Open Cost Calculator</AdminButton>
          </Link>
        }
      />

      <FilterBar plain onSearch={filters.search} onClear={filters.clear}>
        <FilterSearch value={filters.draft.q} onChange={(value) => filters.set('q', value)} placeholder="Search estimates" />
        <FilterSelect value={filters.draft.status} onChange={(value) => filters.set('status', value)} className="w-48">
          <option value="">All statuses</option>
          {Object.entries(STATUS_LABELS)
            .filter(([value]) => !['estimated', 'converted'].includes(value))
            .map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
        </FilterSelect>
      </FilterBar>

      <Panel title={`Estimates (${total})`}>
        {rows.length === 0 ? (
          <EmptyRecords title="No estimates" description="Use Cost Calculator → Save as Estimate to create one." />
        ) : (
          <table className="min-w-full">
            <thead>
              <tr>
                <Th>Estimate Number</Th>
                <Th>Date</Th>
                <Th>Client</Th>
                <Th>Project</Th>
                <Th>Type</Th>
                <Th>Final Hours</Th>
                <Th>Resource</Th>
                <Th>Ops</Th>
                <Th>Additional</Th>
                <Th>Total Internal</Th>
                <Th>Client Price</Th>
                <Th>Margin %</Th>
                <Th>Status</Th>
                <Th>Created By</Th>
                <Th>Actions</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={String(row.id)}>
                  <Td>{String(row.estimate_code)}</Td>
                  <Td>{row.created_at ? new Date(String(row.created_at)).toLocaleDateString() : '—'}</Td>
                  <Td>{String(row.client_name || '—')}</Td>
                  <Td>
                    <Link className="font-medium text-secondary" href={`/admin/cost-center/estimates/${row.id}`}>
                      {String(row.project_name || row.estimate_name || '—')}
                    </Link>
                  </Td>
                  <Td>{String(row.project_type || '—')}</Td>
                  <Td>{Number(row.final_approved_hours || 0).toFixed(1)}</Td>
                  <Td>{money(row.resource_cost)}</Td>
                  <Td>{money(row.project_operational_cost)}</Td>
                  <Td>{money(row.additional_cost)}</Td>
                  <Td>{money(row.total_internal_cost)}</Td>
                  <Td>{money(row.proposed_client_price)}</Td>
                  <Td>{pct(row.profit_margin_pct)}</Td>
                  <Td>
                    <CcBadge value={String(row.status)} />
                  </Td>
                  <Td>{String(row.created_by_name || '—')}</Td>
                  <Td>
                    <div className="flex flex-wrap gap-2">
                      <Link className="text-xs font-medium text-secondary" href={`/admin/cost-center/estimates/${row.id}`}>
                        View
                      </Link>
                      <button
                        type="button"
                        className="text-xs font-medium text-secondary disabled:opacity-40"
                        disabled={busy === String(row.id)}
                        onClick={() => duplicate(String(row.id))}
                      >
                        Duplicate to Calculator
                      </button>
                      {row.status !== 'archived' ? (
                        <Link
                          className="text-xs font-medium text-secondary"
                          href={`/admin/finance/quotations/new?estimateId=${row.id}`}
                        >
                          Use in Quotation
                        </Link>
                      ) : null}
                      {row.status !== 'archived' ? (
                        <button
                          type="button"
                          className="text-xs text-rose-600 disabled:opacity-40"
                          disabled={busy === String(row.id)}
                          onClick={() => archive(String(row.id))}
                        >
                          Archive
                        </button>
                      ) : null}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </CcShell>
  );
}

export default function EstimatesPage() {
  return (
    <Suspense fallback={<p className="text-sm text-slate-500">Loading estimates…</p>}>
      <EstimatesContent />
    </Suspense>
  );
}
