'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import AdminSection from '@/components/admin/AdminSection';
import AdminButton from '@/components/admin/AdminButton';
import { EmptyRecords, FilterBar, FilterSearch, FilterSelect, useListFilters } from '@/components/admin/ListFilters';
import { FinanceShell, FinanceTd, FinanceTh, Pager, StatusBadge, money } from '@/components/admin/finance/FinanceUi';
import Icon from '@/components/ui/AppIcon';
import { QUOTATION_STATUSES, QUOTATION_STATUS_LABELS } from '@/lib/finance/quotation-types';

const initialFilters = { q: '', status: '' };

export default function QuotationsPage() {
  const filters = useListFilters(initialFilters);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    const { q, status, page } = filters.applied;
    const params = new URLSearchParams({ page: String(page), pageSize: '25' });
    if (q) params.set('q', q);
    if (status) params.set('status', status);
    fetch(`/api/admin/finance/quotations?${params}`)
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.error || 'Failed to load');
        setRows(body.rows || []);
        setTotal(body.total || 0);
        setError('');
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load'));
  }, [filters.applied]);

  return (
    <FinanceShell>
      <AdminPageHeader
        title="Quotations"
        description="Create, finalize, send and convert quotations to invoices."
        action={
          <Link href="/admin/finance/quotations/new">
            <AdminButton variant="primary">Create quotation</AdminButton>
          </Link>
        }
      />
      <FilterBar onSearch={filters.search} onClear={filters.clear}>
        <FilterSearch
          value={filters.draft.q}
          onChange={(value) => filters.set('q', value)}
          placeholder="Search quotation, client, estimate…"
        />
        <FilterSelect value={filters.draft.status} onChange={(value) => filters.set('status', value)} className="w-48">
          <option value="">All statuses</option>
          {QUOTATION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {QUOTATION_STATUS_LABELS[s] || s}
            </option>
          ))}
        </FilterSelect>
      </FilterBar>
      {error && <p className="text-sm text-rose-700">{error}</p>}
      <AdminSection title="Quotations">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px]">
            <thead>
              <tr>
                <FinanceTh>Quotation Number</FinanceTh>
                <FinanceTh>Date</FinanceTh>
                <FinanceTh>Client</FinanceTh>
                <FinanceTh>Project</FinanceTh>
                <FinanceTh>Estimate Reference</FinanceTh>
                <FinanceTh>Currency</FinanceTh>
                <FinanceTh>Subtotal</FinanceTh>
                <FinanceTh>Tax</FinanceTh>
                <FinanceTh>Grand Total</FinanceTh>
                <FinanceTh>Valid Until</FinanceTh>
                <FinanceTh>Status</FinanceTh>
                <FinanceTh>Created By</FinanceTh>
                <FinanceTh>Actions</FinanceTh>
              </tr>
            </thead>
            {rows.length > 0 && (
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <FinanceTd>
                      <span className="font-semibold text-slate-900">{row.quotation_number || 'Draft'}</span>
                    </FinanceTd>
                    <FinanceTd>{String(row.quotation_date || '').slice(0, 10)}</FinanceTd>
                    <FinanceTd>{row.client_name}</FinanceTd>
                    <FinanceTd>{row.project_name_snapshot || row.project_name || '—'}</FinanceTd>
                    <FinanceTd>{row.estimate_code || '—'}</FinanceTd>
                    <FinanceTd>{row.currency || 'INR'}</FinanceTd>
                    <FinanceTd>{money(row.subtotal)}</FinanceTd>
                    <FinanceTd>{money(row.tax_amount)}</FinanceTd>
                    <FinanceTd>{money(row.grand_total)}</FinanceTd>
                    <FinanceTd>{row.valid_until ? String(row.valid_until).slice(0, 10) : '—'}</FinanceTd>
                    <FinanceTd>
                      <StatusBadge value={row.status} />
                    </FinanceTd>
                    <FinanceTd>{row.created_by_name || '—'}</FinanceTd>
                    <FinanceTd>
                      <Link
                        href={`/admin/finance/quotations/${row.id}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                        aria-label="View quotation"
                      >
                        <Icon name="EyeIcon" size={16} />
                      </Link>
                    </FinanceTd>
                  </tr>
                ))}
              </tbody>
            )}
          </table>
        </div>
        {rows.length === 0 && !error && (
          <EmptyRecords
            title="No quotations found"
            description="Try adjusting filters or create a new quotation."
            action={
              <Link href="/admin/finance/quotations/new">
                <AdminButton variant="primary">Create quotation</AdminButton>
              </Link>
            }
          />
        )}
        <Pager page={filters.applied.page} pageSize={25} total={total} onPage={filters.setPage} />
      </AdminSection>
    </FinanceShell>
  );
}