'use client';

import { useEffect, useState } from 'react';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import AdminButton from '@/components/admin/AdminButton';
import AdminAlert from '@/components/admin/AdminAlert';
import { CcBadge, CcShell, Field, Panel, Stat, Td, Th, inputClass, money } from '@/components/admin/cost-center/ui';
import { OPS_CATEGORIES, OPS_CATEGORY_LABELS } from '@/lib/cost-center/types';

type Cost = {
  id?: string;
  cost_name: string;
  monthly_amount: string;
  qty: string;
  line_total?: number | string;
  category: string;
  active: boolean;
  notes: string;
  sort_order: number;
};

const empty: Cost = {
  cost_name: '',
  monthly_amount: '0',
  qty: '1',
  category: 'other',
  active: true,
  notes: '',
  sort_order: 100,
};

function lineTotal(unit: string | number, qty: string | number) {
  const u = Number(String(unit).replace(/,/g, '')) || 0;
  const q = Number(String(qty).replace(/,/g, '')) || 0;
  return Math.round((u * q + Number.EPSILON) * 100) / 100;
}

export default function OperationalCostsPage() {
  const [rows, setRows] = useState<Cost[]>([]);
  const [overhead, setOverhead] = useState<Record<string, unknown> | null>(null);
  const [form, setForm] = useState<Cost>(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [resourceCount, setResourceCount] = useState('1');
  const [utilizationPct, setUtilizationPct] = useState('80');
  const [savingAssumptions, setSavingAssumptions] = useState(false);

  const load = () => {
    fetch('/api/admin/cost-center/operational-costs')
      .then((r) => r.json())
      .then((body) => {
        setRows(body.rows || []);
        setOverhead(body.overhead || null);
        if (body.overhead) {
          setResourceCount(String(body.overhead.ops_resource_count ?? 1));
          setUtilizationPct(String(body.overhead.ops_utilization_pct ?? 80));
        }
      });
  };

  useEffect(load, []);

  const saveAssumptions = async () => {
    setSavingAssumptions(true);
    setError('');
    const res = await fetch('/api/admin/cost-center/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ops_resource_count: resourceCount,
        ops_utilization_pct: utilizationPct,
      }),
    });
    const body = await res.json().catch(() => ({}));
    setSavingAssumptions(false);
    if (!res.ok) {
      setError(body.error || 'Could not save overhead assumptions');
      return;
    }
    load();
  };

  const save = async () => {
    setError('');
    const res = await fetch(
      editing ? `/api/admin/cost-center/operational-costs/${editing}` : '/api/admin/cost-center/operational-costs',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      }
    );
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || 'Could not save cost');
      return;
    }
    setOpen(false);
    setEditing(null);
    setForm(empty);
    load();
  };

  const remove = async (id: string) => {
    if (!window.confirm('Delete this operational cost?')) return;
    const res = await fetch(`/api/admin/cost-center/operational-costs/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error || 'Could not delete');
      return;
    }
    load();
  };

  const previewTotal = lineTotal(form.monthly_amount, form.qty);

  return (
    <CcShell>
      <AdminPageHeader
        title="Operational Costs"
        description="Set unit monthly cost and quantity (seats, licenses, subscriptions). Monthly total = unit × qty."
        action={
          <AdminButton
            variant="primary"
            onClick={() => {
              setEditing(null);
              setForm(empty);
              setOpen(true);
            }}
          >
            + Add Cost
          </AdminButton>
        }
      />
      {error ? <AdminAlert variant="error">{error}</AdminAlert> : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Monthly Ops Cost" value={money(overhead?.monthly_operational_cost)} />
        <Stat
          label="Hours / Person"
          value={Number(overhead?.hours_per_person || overhead?.productive_hours_per_month || 0).toFixed(1)}
        />
        <Stat
          label="Team Productive Hours"
          value={Number(overhead?.team_productive_hours || 0).toFixed(1)}
          hint={`${Number(overhead?.ops_resource_count || 0)} × ${Number(overhead?.hours_per_person || 0).toFixed(1)} × ${Number(overhead?.ops_utilization_pct || 0)}%`}
        />
        <Stat
          label="Ops Cost / Hour"
          value={money(overhead?.operational_cost_per_hour)}
          hint={String(overhead?.formula || '')}
        />
      </div>

      <Panel title="Overhead allocation (editable)">
        <div className="grid gap-3 p-4 md:grid-cols-3">
          <Field label="Productive resources" hint="Headcount spreading monthly ops">
            <input
              className={inputClass}
              type="number"
              min={0.01}
              step="1"
              value={resourceCount}
              onChange={(e) => setResourceCount(e.target.value)}
            />
          </Field>
          <Field label="Utilization %" hint="e.g. 80 for conservative billable capacity">
            <input
              className={inputClass}
              type="number"
              min={1}
              max={100}
              step="1"
              value={utilizationPct}
              onChange={(e) => setUtilizationPct(e.target.value)}
            />
          </Field>
          <div className="flex items-end">
            <AdminButton variant="primary" onClick={saveAssumptions} disabled={savingAssumptions}>
              {savingAssumptions ? 'Updating…' : 'Update Ops / Hour'}
            </AdminButton>
          </div>
        </div>
      </Panel>

      <Panel title="Monthly business costs">
        <table className="min-w-full">
          <thead>
            <tr>
              <Th>Cost Name</Th>
              <Th>Category</Th>
              <Th>Qty</Th>
              <Th>Unit / Month</Th>
              <Th>Line Total</Th>
              <Th>Status</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <Td>{row.cost_name}</Td>
                <Td>{OPS_CATEGORY_LABELS[row.category] || row.category}</Td>
                <Td>{Number(row.qty ?? 1)}</Td>
                <Td>{money(row.monthly_amount)}</Td>
                <Td className="font-medium">{money(row.line_total ?? lineTotal(row.monthly_amount, row.qty ?? 1))}</Td>
                <Td>
                  <CcBadge value={row.active ? 'active' : 'inactive'} />
                </Td>
                <Td>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="text-sm text-secondary"
                      onClick={() => {
                        setEditing(row.id || null);
                        const category = (OPS_CATEGORIES as readonly string[]).includes(row.category)
                          ? row.category
                          : 'other';
                        setForm({
                          cost_name: row.cost_name,
                          monthly_amount: String(row.monthly_amount ?? '0'),
                          qty: String(row.qty ?? 1),
                          category,
                          active: row.active !== false,
                          notes: row.notes || '',
                          sort_order: Number(row.sort_order) || 100,
                        });
                        setOpen(true);
                      }}
                    >
                      Edit
                    </button>
                    <button type="button" className="text-sm text-rose-600" onClick={() => row.id && remove(row.id)}>
                      Delete
                    </button>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      {open ? (
        <Panel title={editing ? 'Edit operational cost' : 'New operational cost'}>
          <div className="grid gap-3 p-4 md:grid-cols-2">
            <Field label="Cost name">
              <input className={inputClass} value={form.cost_name} onChange={(e) => setForm({ ...form, cost_name: e.target.value })} />
            </Field>
            <Field label="Category">
              <select className={inputClass} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {OPS_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {OPS_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Qty (seats / licenses / subscriptions)">
              <input
                type="number"
                min={0.01}
                step="1"
                className={inputClass}
                value={form.qty}
                onChange={(e) => setForm({ ...form, qty: e.target.value })}
              />
            </Field>
            <Field label="Unit monthly amount">
              <input
                type="number"
                min={0}
                step="0.01"
                className={inputClass}
                value={form.monthly_amount}
                onChange={(e) => setForm({ ...form, monthly_amount: e.target.value })}
              />
            </Field>
            <Field label="Line total (unit × qty)">
              <input className={inputClass} value={money(previewTotal)} readOnly />
            </Field>
            <Field label="Notes">
              <input className={inputClass} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
              Active
            </label>
            <div className="flex gap-2 md:col-span-2">
              <AdminButton variant="primary" onClick={save}>
                Save
              </AdminButton>
              <AdminButton onClick={() => setOpen(false)}>Cancel</AdminButton>
            </div>
          </div>
        </Panel>
      ) : null}
    </CcShell>
  );
}
