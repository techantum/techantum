'use client';

import { useEffect, useState } from 'react';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import AdminButton from '@/components/admin/AdminButton';
import AdminAlert from '@/components/admin/AdminAlert';
import { CcBadge, CcShell, Panel, Td, Th, money } from '@/components/admin/cost-center/ui';

type ResourceRate = {
  id: string | null;
  employee_id: string;
  employee_code: string | null;
  full_name: string;
  designation: string | null;
  department: string | null;
  annual_ctc: string | null;
  monthly_salary: number;
  productive_hours_per_month: number;
  calculated_hourly: number;
  hourly_override: string | null;
  hourly_cost: number;
  active: boolean;
  employee_status: string;
};

export default function ResourceRatesPage() {
  const [rows, setRows] = useState<ResourceRate[]>([]);
  const [productiveHours, setProductiveHours] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');

  const load = () => {
    fetch('/api/admin/cost-center/rates')
      .then((r) => r.json())
      .then((body) => {
        if (body.error) {
          setError(body.error);
          return;
        }
        setRows(body.rows || []);
        setProductiveHours(Number(body.productive_hours_per_month) || 0);
        setError('');
      })
      .catch(() => setError('Could not load payroll resource rates'));
  };

  useEffect(load, []);

  const toggleActive = async (employeeId: string, active: boolean) => {
    setBusy(employeeId);
    setError('');
    setMessage('');
    const res = await fetch(`/api/admin/cost-center/rates/${employeeId}/active`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setError(body.error || 'Could not update status');
      return;
    }
    setMessage(active ? 'Resource enabled for estimation' : 'Resource disabled for estimation');
    load();
  };

  const sync = async () => {
    setBusy('sync');
    setError('');
    const res = await fetch('/api/admin/cost-center/rates/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    const body = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setError(body.error || 'Could not sync payroll');
      return;
    }
    setRows(body.rows || []);
    setProductiveHours(Number(body.productive_hours_per_month) || 0);
    setMessage('Synced from HR payroll');
  };

  return (
    <CcShell>
      <AdminPageHeader
        title="Resource Rates"
        description="Hourly cost is calculated from payroll annual CTC ÷ productive hours/month. Only enabled resources appear in Cost Calculator."
        action={
          <AdminButton variant="secondary" onClick={sync} disabled={busy === 'sync'}>
            {busy === 'sync' ? 'Syncing…' : 'Sync from Payroll'}
          </AdminButton>
        }
      />
      {error ? <AdminAlert variant="error">{error}</AdminAlert> : null}
      {message ? <AdminAlert>{message}</AdminAlert> : null}

      <Panel
        title="Payroll resources"
        action={
          <span className="text-xs text-slate-500">
            Productive hours/month: {productiveHours ? productiveHours.toFixed(1) : '—'} (from Cost Center settings)
          </span>
        }
      >
        <table className="min-w-full">
          <thead>
            <tr>
              <Th>Employee</Th>
              <Th>Code</Th>
              <Th>Designation</Th>
              <Th>Department</Th>
              <Th>Annual CTC</Th>
              <Th>Monthly</Th>
              <Th>Hourly (calculated)</Th>
              <Th>For estimation</Th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <Td className="text-slate-400">No payroll employees with CTC found</Td>
                <Td>—</Td>
                <Td>—</Td>
                <Td>—</Td>
                <Td>—</Td>
                <Td>—</Td>
                <Td>—</Td>
                <Td>—</Td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.employee_id}>
                  <Td>
                    <div className="font-medium text-slate-900">{row.full_name}</div>
                    {row.employee_status !== 'active' ? (
                      <div className="text-[11px] text-amber-600">HR status: {row.employee_status}</div>
                    ) : null}
                  </Td>
                  <Td>{row.employee_code || '—'}</Td>
                  <Td>{row.designation || '—'}</Td>
                  <Td>{row.department || '—'}</Td>
                  <Td>{money(row.annual_ctc)}</Td>
                  <Td>{money(row.monthly_salary)}</Td>
                  <Td>
                    <span className="font-semibold">{money(row.hourly_cost)}</span>
                    <div className="text-[11px] text-slate-400">
                      CTC÷12÷{row.productive_hours_per_month.toFixed(1)} hrs
                    </div>
                  </Td>
                  <Td>
                    <div className="flex items-center gap-2">
                      <CcBadge value={row.active ? 'active' : 'inactive'} />
                      <button
                        type="button"
                        className="text-xs font-medium text-secondary disabled:opacity-40"
                        disabled={busy === row.employee_id}
                        onClick={() => toggleActive(row.employee_id, !row.active)}
                      >
                        {row.active ? 'Disable' : 'Enable'}
                      </button>
                    </div>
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
