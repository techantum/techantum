'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import AdminButton from '@/components/admin/AdminButton';
import AdminStatCard from '@/components/admin/AdminStatCard';
import OverheadDonut from '@/components/admin/cost-center/OverheadDonut';
import Icon from '@/components/ui/AppIcon';
import { CcBadge, CcBreadcrumb, CcShell, Panel, Td, Th, money } from '@/components/admin/cost-center/ui';

type Dashboard = {
  totals: {
    total_estimates: number;
    draft_estimates: number;
    approved_estimates: number;
    archived_estimates: number;
    average_project_cost: number;
    monthly_operational_cost: number;
    monthly_ops_items: number;
    monthly_resource_salaries: number;
    monthly_other_expenses: number;
    resource_employee_count: number;
    total_annual_ctc: number;
    by_category: Record<string, number>;
  };
  recent: Record<string, unknown>[];
};

export default function CostCenterDashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/admin/cost-center/dashboard')
      .then((r) => r.json())
      .then((body) => {
        if (body.error) setError(body.error);
        else setData(body);
      })
      .catch(() => setError('Could not load dashboard'));
  }, []);

  const t = data?.totals;

  const opsCombined = useMemo(() => {
    const cat = t?.by_category || {};
    return (
      Number(cat.per_seat || 0) +
      Number(cat.ai_tools || 0) +
      Number(cat.subscriptions || 0) +
      Number(cat.others || 0) +
      Number(t?.monthly_other_expenses || 0)
    );
  }, [t]);

  const slices = useMemo(
    () => [
      { label: 'Resource Cost (Salaries)', value: Number(t?.monthly_resource_salaries || 0), color: '#ea580c' },
      { label: 'Operational Cost', value: opsCombined, color: '#fdba74' },
    ],
    [t, opsCombined]
  );

  return (
    <CcShell>
      <CcBreadcrumb items={[{ label: 'Cost Center', href: '/admin/cost-center' }, { label: 'Dashboard' }]} />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-bricolage text-2xl font-bold tracking-tight text-slate-900">Cost Center Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">Track estimates, operational costs and resource utilization.</p>
        </div>
        <Link href="/admin/cost-center/estimates/new">
          <AdminButton variant="primary">+ New Estimate</AdminButton>
        </Link>
      </div>

      {error ? <p className="text-sm text-rose-600">{error}</p> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <AdminStatCard label="Total Estimates" value={t?.total_estimates ?? '—'} icon="ClipboardDocumentListIcon" accent="violet" />
        <AdminStatCard label="Approved" value={t?.approved_estimates ?? '—'} icon="CheckCircleIcon" accent="green" />
        <AdminStatCard label="Draft" value={t?.draft_estimates ?? '—'} icon="ClockIcon" accent="amber" />
        <AdminStatCard label="Archived" value={t?.archived_estimates ?? '—'} icon="XCircleIcon" accent="rose" />
        <AdminStatCard label="Avg. Project Cost" value={money(t?.average_project_cost)} icon="Square3Stack3DIcon" accent="violet" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Operational Cost (Monthly)">
          <div className="p-5">
            <OverheadDonut total={Number(t?.monthly_operational_cost || 0)} slices={slices} />
            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500 sm:grid-cols-4">
              <span>Per seat {money(t?.by_category?.per_seat)}</span>
              <span>AI tools {money(t?.by_category?.ai_tools)}</span>
              <span>Subscriptions {money(t?.by_category?.subscriptions)}</span>
              <span>Others {money((t?.by_category?.others || 0) + (t?.monthly_other_expenses || 0))}</span>
            </div>
          </div>
        </Panel>

        <Panel title="Resource Cost">
          <div className="grid gap-3 p-5 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-100 bg-slate-50/80 px-4 py-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Active Resources</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">{t?.resource_employee_count ?? '—'}</p>
            </div>
            <div className="rounded-2xl border border-slate-100 bg-slate-50/80 px-4 py-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Annual CTC</p>
              <p className="mt-2 text-xl font-bold text-slate-900">{money(t?.total_annual_ctc)}</p>
            </div>
            <div className="rounded-2xl border border-orange-100 bg-orange-50/70 px-4 py-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-orange-700/70">Monthly Resource Cost</p>
              <p className="mt-2 text-xl font-bold text-orange-800">{money(t?.monthly_resource_salaries)}</p>
            </div>
          </div>
        </Panel>
      </div>

      <Panel
        title="Recent Estimates"
        action={
          <Link href="/admin/cost-center/estimates" className="inline-flex items-center gap-1 text-sm font-semibold text-secondary">
            View All <Icon name="ArrowRightIcon" size={14} />
          </Link>
        }
      >
        <table className="min-w-full">
          <thead>
            <tr>
              <Th>Project</Th>
              <Th>Client</Th>
              <Th>Hours</Th>
              <Th>Resource Cost</Th>
              <Th>Ops Cost</Th>
              <Th>Total</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody>
            {(data?.recent || []).length === 0 ? (
              <tr>
                <td colSpan={7} className="border-b border-slate-100 px-3 py-8 text-center text-sm text-slate-500">
                  No estimates yet. Create one to start tracking project cost.
                </td>
              </tr>
            ) : (
              (data?.recent || []).map((row) => (
                <tr key={String(row.id)} className="hover:bg-slate-50/60">
                  <Td>
                    <Link className="font-medium text-secondary hover:underline" href={`/admin/cost-center/estimates/${row.id}`}>
                      {String(row.project_name || row.estimate_name || '—')}
                    </Link>
                  </Td>
                  <Td>{String(row.client_name || '—')}</Td>
                  <Td>{Number(row.final_approved_hours || 0).toFixed(0)}</Td>
                  <Td>{money(row.resource_cost)}</Td>
                  <Td>{money(row.project_operational_cost)}</Td>
                  <Td className="font-semibold text-slate-900">{money(row.total_internal_cost)}</Td>
                  <Td>
                    <CcBadge value={String(row.status || '')} />
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Panel>
    </CcShell>
  );
}
