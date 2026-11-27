'use client';

import { useEffect, useMemo, useState } from 'react';
import AdminButton from '@/components/admin/AdminButton';
import AdminAlert from '@/components/admin/AdminAlert';
import AdminStatCard from '@/components/admin/AdminStatCard';
import Icon from '@/components/ui/AppIcon';
import { CcBadge, CcBreadcrumb, CcShell, Field, Panel, Td, Th, inputClass, money } from '@/components/admin/cost-center/ui';

type Rate = {
  id?: string;
  role_key: string;
  role_label: string;
  hourly_cost: string;
  active: boolean;
  sort_order: number;
  source?: 'hr' | 'manual';
  synced?: boolean;
  employee_count?: number;
  avg_annual_ctc?: number | string;
  hr_hourly_cost?: number;
  min_hourly_cost?: number | string;
  max_hourly_cost?: number | string;
};

export default function ResourceRatesPage() {
  const [rows, setRows] = useState<Rate[]>([]);
  const [meta, setMeta] = useState<{ formula?: string; productive_hours_per_month?: number }>({});
  const [form, setForm] = useState<Rate | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [query, setQuery] = useState('');

  const load = () => {
    fetch('/api/admin/cost-center/rates')
      .then((r) => r.json())
      .then((body) => {
        setRows(body.rows || []);
        setMeta({
          formula: body.formula,
          productive_hours_per_month: body.productive_hours_per_month,
        });
      });
  };

  useEffect(load, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (row) => row.role_label.toLowerCase().includes(q) || row.role_key.toLowerCase().includes(q)
    );
  }, [rows, query]);

  const save = async () => {
    if (!form) return;
    setError('');
    const res = await fetch(form.id ? `/api/admin/cost-center/rates/${form.id}` : '/api/admin/cost-center/rates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role_key: form.role_key,
        role_label: form.role_label,
        hourly_cost: form.hourly_cost,
        sort_order: form.sort_order,
        active: true,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || 'Could not save rate');
      return;
    }
    setForm(null);
    setMessage('Hourly rate updated for this HR designation.');
    load();
  };

  const syncFromHr = async () => {
    setError('');
    setMessage('');
    setSyncing(true);
    try {
      const res = await fetch('/api/admin/cost-center/rates/sync-from-hr', { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error || 'Could not sync from HR');
        return;
      }
      setMessage(`Synced ${body.synced || 0} HR designation${body.synced === 1 ? '' : 's'}.`);
      load();
    } finally {
      setSyncing(false);
    }
  };

  return (
    <CcShell>
      <CcBreadcrumb items={[{ label: 'Cost Center', href: '/admin/cost-center' }, { label: 'Resource Rates' }]} />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-bricolage text-2xl font-bold tracking-tight text-slate-900">Resource Rates</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage role-wise average hourly rates for project estimation and cost planning.
          </p>
        </div>
        <AdminButton variant="primary" onClick={syncFromHr} disabled={syncing}>
          <span className="inline-flex items-center gap-1.5">
            <Icon name="ArrowPathIcon" size={16} />
            {syncing ? 'Syncing…' : 'Sync from HR'}
          </span>
        </AdminButton>
      </div>

      {error ? <AdminAlert variant="error">{error}</AdminAlert> : null}
      {message ? <AdminAlert variant="success">{message}</AdminAlert> : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <AdminStatCard label="Total Roles" value={String(rows.length)} icon="UserGroupIcon" accent="violet" />
        <AdminStatCard
          label="Productive Hours / Month"
          value={Number(meta.productive_hours_per_month || 0).toFixed(1)}
          icon="ClockIcon"
          accent="green"
        />
        <AdminStatCard
          label="Hourly Formula"
          value="CTC ÷ Annual Hours"
          hint="(Working Days × Productive Hours × 12)"
          icon="CalculatorIcon"
          accent="amber"
        />
      </div>

      <Panel
        title="System Roles & Average Hourly Cost"
        action={
          <div className="relative">
            <Icon
              name="MagnifyingGlassIcon"
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              className="w-64 rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-700 outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/15"
              placeholder="Search role by name or key..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        }
      >
        <table className="min-w-full">
          <thead>
            <tr>
              <Th>Role / Designation</Th>
              <Th>Key</Th>
              <Th>Average Hourly Cost (₹)</Th>
              <Th>Status</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => (
              <tr key={row.role_key} className="hover:bg-slate-50/60">
                <Td>
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary/10 text-secondary">
                      <Icon name="UserIcon" size={16} />
                    </span>
                    <div>
                      <p className="font-medium text-slate-800">{row.role_label}</p>
                      {row.employee_count != null ? (
                        <p className="text-[11px] text-slate-400">{row.employee_count} people · HR</p>
                      ) : (
                        <p className="text-[11px] text-slate-400">From HR</p>
                      )}
                    </div>
                  </div>
                </Td>
                <Td>
                  <code className="rounded-md bg-slate-50 px-2 py-1 text-xs text-slate-600">{row.role_key}</code>
                </Td>
                <Td className="font-semibold text-slate-900">{money(row.hourly_cost)}</Td>
                <Td>
                  <CcBadge value="active" />
                </Td>
                <Td>
                  <button
                    type="button"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-secondary"
                    title="Edit hourly rate"
                    onClick={() => setForm({ ...row })}
                  >
                    <Icon name="PencilSquareIcon" size={16} />
                  </button>
                </Td>
              </tr>
            ))}
            {!filtered.length ? (
              <tr>
                <td colSpan={5} className="border-b border-slate-100 px-3 py-10 text-center text-sm text-slate-500">
                  {rows.length
                    ? 'No roles match your search.'
                    : 'No active HR designations with CTC found. Add designation + CTC in HR, then Sync from HR.'}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </Panel>

      {form ? (
        <Panel title={`Edit rate — ${form.role_label}`}>
          <div className="grid gap-3 p-4 md:grid-cols-2">
            <Field label="Role / Designation">
              <input className={inputClass} value={form.role_label} disabled />
            </Field>
            <Field label="Key">
              <input className={inputClass} value={form.role_key} disabled />
            </Field>
            <Field label="Average Hourly Cost (₹)" hint="Derived from HR CTC. Override only when needed.">
              <input
                type="number"
                className={inputClass}
                value={form.hourly_cost}
                onChange={(e) => setForm({ ...form, hourly_cost: e.target.value })}
              />
            </Field>
            <div className="flex items-end gap-2">
              <AdminButton variant="primary" onClick={save}>
                Save
              </AdminButton>
              <AdminButton onClick={() => setForm(null)}>Cancel</AdminButton>
            </div>
          </div>
        </Panel>
      ) : null}
    </CcShell>
  );
}
