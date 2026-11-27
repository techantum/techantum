'use client';

import { useEffect, useMemo, useState } from 'react';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import AdminButton from '@/components/admin/AdminButton';
import AdminAlert from '@/components/admin/AdminAlert';
import AdminStatCard from '@/components/admin/AdminStatCard';
import Icon from '@/components/ui/AppIcon';
import { CcBadge, CcShell, Field, Panel, Td, Th, inputClass, money } from '@/components/admin/cost-center/ui';
import { OPS_CATEGORIES, OPS_CATEGORY_LABELS, type OpsCategory } from '@/lib/cost-center/types';

type Cost = {
  id?: string;
  cost_name: string;
  monthly_amount: string;
  category: string;
  active: boolean;
  notes: string;
  sort_order: number;
};

type Overhead = {
  by_category?: Record<string, number>;
  monthly_ops_items?: number;
  monthly_resource_salaries?: number;
  resource_employee_count?: number;
  monthly_other_expenses?: number;
  other_expense_count?: number;
  other_expenses_month?: string;
  monthly_operational_cost?: number;
  monthly_overhead?: number;
  productive_hours_per_month?: number;
  operational_cost_per_hour?: number;
  formula?: string;
};

const CATEGORY_META: Record<
  OpsCategory,
  { description: string; icon: string; accent: 'default' | 'amber' | 'blue' | 'green' | 'violet' | 'rose' }
> = {
  per_seat: {
    description: 'Workstation seats, office tools, and shared seat allocations.',
    icon: 'ComputerDesktopIcon',
    accent: 'blue',
  },
  ai_tools: {
    description: 'ChatGPT, Claude, Copilot, and other AI assistant seats.',
    icon: 'SparklesIcon',
    accent: 'violet',
  },
  subscriptions: {
    description: 'SaaS, hosting, internet, and recurring product subscriptions.',
    icon: 'RectangleStackIcon',
    accent: 'green',
  },
  others: {
    description: 'Misc monthly operational costs not covered above.',
    icon: 'EllipsisHorizontalCircleIcon',
    accent: 'amber',
  },
};

const empty = (category: OpsCategory = 'others'): Cost => ({
  cost_name: '',
  monthly_amount: '0',
  category,
  active: true,
  notes: '',
  sort_order: 100,
});

export default function OperationalCostsPage() {
  const [rows, setRows] = useState<Cost[]>([]);
  const [overhead, setOverhead] = useState<Overhead | null>(null);
  const [form, setForm] = useState<Cost>(empty('per_seat'));
  const [editing, setEditing] = useState<string | null>(null);
  const [selected, setSelected] = useState<OpsCategory>('per_seat');
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);

  const load = () => {
    fetch('/api/admin/cost-center/operational-costs')
      .then((r) => r.json())
      .then((body) => {
        setRows(body.rows || []);
        setOverhead(body.overhead || null);
      });
  };

  useEffect(load, []);

  const grouped = useMemo(() => {
    const map: Record<OpsCategory, Cost[]> = {
      per_seat: [],
      ai_tools: [],
      subscriptions: [],
      others: [],
    };
    for (const row of rows) {
      const key = OPS_CATEGORIES.includes(row.category as OpsCategory) ? (row.category as OpsCategory) : 'others';
      map[key].push(row);
    }
    return map;
  }, [rows]);

  const selectedRows = grouped[selected] || [];
  const totalOverhead = overhead?.monthly_overhead ?? overhead?.monthly_operational_cost ?? 0;

  const openCreate = (category: OpsCategory = selected) => {
    setEditing(null);
    setForm(empty(category));
    setSelected(category);
    setOpen(true);
  };

  const openEdit = (row: Cost) => {
    setEditing(row.id || null);
    setForm({
      cost_name: row.cost_name,
      monthly_amount: String(row.monthly_amount),
      category: row.category,
      active: row.active,
      notes: row.notes || '',
      sort_order: row.sort_order,
    });
    if (OPS_CATEGORIES.includes(row.category as OpsCategory)) {
      setSelected(row.category as OpsCategory);
    }
    setOpen(true);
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
    if (OPS_CATEGORIES.includes(form.category as OpsCategory)) {
      setSelected(form.category as OpsCategory);
    }
    setOpen(false);
    setEditing(null);
    setForm(empty(selected));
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

  return (
    <CcShell>
      <AdminPageHeader
        title="Operational Costs"
        description="Track per-seat, AI tools, subscriptions and other monthly ops. Combined with salaries into overhead."
        action={
          <AdminButton variant="primary" onClick={() => openCreate(selected)}>
            + Add Cost
          </AdminButton>
        }
      />
      {error ? <AdminAlert variant="error">{error}</AdminAlert> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AdminStatCard
          label="Total Monthly Overhead"
          value={money(totalOverhead)}
          hint="Ops + salaries + other expenses"
          icon="ChartBarIcon"
          accent="blue"
        />
        <AdminStatCard
          label="Resource Salaries"
          value={money(overhead?.monthly_resource_salaries)}
          hint={`${overhead?.resource_employee_count || 0} active · CTC ÷ 12`}
          icon="UsersIcon"
          accent="green"
        />
        <AdminStatCard
          label="Per Seat Costs"
          value={money(overhead?.by_category?.per_seat)}
          icon="ComputerDesktopIcon"
          accent="blue"
        />
        <AdminStatCard
          label="AI Tools"
          value={money(overhead?.by_category?.ai_tools)}
          icon="SparklesIcon"
          accent="violet"
        />
        <AdminStatCard
          label="Subscriptions"
          value={money(overhead?.by_category?.subscriptions)}
          icon="RectangleStackIcon"
          accent="green"
        />
        <AdminStatCard
          label="Others"
          value={money(overhead?.by_category?.others)}
          icon="EllipsisHorizontalCircleIcon"
          accent="amber"
        />
        <AdminStatCard
          label="Productive Hours / Month"
          value={Number(overhead?.productive_hours_per_month || 0).toFixed(1)}
          icon="ClockIcon"
          accent="amber"
        />
        <AdminStatCard
          label="Overhead / Hour"
          value={money(overhead?.operational_cost_per_hour)}
          hint="Applied on project estimates"
          icon="ChartBarSquareIcon"
          accent="blue"
        />
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {OPS_CATEGORIES.map((category) => {
          const meta = CATEGORY_META[category];
          const items = grouped[category] || [];
          const amount = overhead?.by_category?.[category] ?? 0;
          const active = selected === category;
          return (
            <button
              key={category}
              type="button"
              onClick={() => setSelected(category)}
              className={`rounded-2xl border bg-white p-4 text-left shadow-sm transition ${
                active ? 'border-secondary/50 ring-1 ring-secondary/20' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{OPS_CATEGORY_LABELS[category]}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">{meta.description}</p>
                </div>
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                    meta.accent === 'blue'
                      ? 'bg-sky-100 text-sky-600'
                      : meta.accent === 'green'
                        ? 'bg-emerald-100 text-emerald-600'
                        : meta.accent === 'amber'
                          ? 'bg-amber-100 text-amber-600'
                          : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <Icon name={meta.icon} size={18} />
                </span>
              </div>
              <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span>
                  {items.length} item{items.length === 1 ? '' : 's'}
                </span>
                <span className="font-semibold text-slate-800">{money(amount)} / month</span>
              </div>
            </button>
          );
        })}
      </div>

      <Panel
        title={OPS_CATEGORY_LABELS[selected]}
        action={
          <AdminButton variant="secondary" onClick={() => openCreate(selected)}>
            + Add {OPS_CATEGORY_LABELS[selected]}
          </AdminButton>
        }
      >
        <p className="border-b border-slate-100 px-4 py-2 text-xs text-slate-500">{CATEGORY_META[selected].description}</p>
        <table className="min-w-full">
          <thead>
            <tr>
              <Th>Cost Name</Th>
              <Th>Monthly Amount</Th>
              <Th>Status</Th>
              <Th>Notes</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {selectedRows.map((row) => (
              <tr key={row.id}>
                <Td>{row.cost_name}</Td>
                <Td>{money(row.monthly_amount)}</Td>
                <Td>
                  <CcBadge value={row.active ? 'active' : 'inactive'} />
                </Td>
                <Td className="max-w-[220px] truncate">{row.notes || '—'}</Td>
                <Td>
                  <div className="flex gap-2">
                    <button type="button" className="text-sm text-secondary" onClick={() => openEdit(row)}>
                      Edit
                    </button>
                    <button type="button" className="text-sm text-rose-600" onClick={() => row.id && remove(row.id)}>
                      Delete
                    </button>
                  </div>
                </Td>
              </tr>
            ))}
            {!selectedRows.length ? (
              <tr>
                <td colSpan={5} className="border-b border-slate-100 px-3 py-6 text-center text-sm text-slate-500">
                  No {OPS_CATEGORY_LABELS[selected].toLowerCase()} costs yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </Panel>

      <Panel title="Monthly Overhead Summary">
        <table className="min-w-full">
          <tbody>
            {(
              [
                ['Per Seat Costs', overhead?.by_category?.per_seat],
                ['AI Tools', overhead?.by_category?.ai_tools],
                ['Subscriptions', overhead?.by_category?.subscriptions],
                ['Others', overhead?.by_category?.others],
                ['Resource Salaries', overhead?.monthly_resource_salaries],
                ['Other Expenses', overhead?.monthly_other_expenses],
              ] as const
            ).map(([label, amount]) => (
              <tr key={label}>
                <Td>{label}</Td>
                <Td className="text-right font-medium">{money(amount)}</Td>
              </tr>
            ))}
            <tr>
              <td className="bg-slate-50 px-3 py-3 text-sm font-semibold text-slate-900">Total Monthly Overhead</td>
              <td className="bg-slate-50 px-3 py-3 text-right text-sm font-semibold text-slate-900">{money(totalOverhead)}</td>
            </tr>
          </tbody>
        </table>
        <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">
          Overhead / hour = total monthly overhead ÷ {Number(overhead?.productive_hours_per_month || 0).toFixed(1)} productive
          hours.
        </p>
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
            <Field label="Monthly amount">
              <input
                type="number"
                className={inputClass}
                value={form.monthly_amount}
                onChange={(e) => setForm({ ...form, monthly_amount: e.target.value })}
              />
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
