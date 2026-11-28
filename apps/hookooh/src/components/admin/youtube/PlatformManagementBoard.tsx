'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import AdminAlert from '@/components/admin/AdminAlert';
import { yt } from '@/components/admin/youtube/YoutubeFrame';
import { useResearchPlatforms } from '@/components/admin/youtube/useResearchPlatforms';
import { PlatformLogo } from '@/components/marketing/BrandIcons';
import { partnerBtnPrimary, partnerBtnSecondary, partnerInput } from '@/components/partner/PartnerUi';
import Icon from '@/components/ui/AppIcon';
import type { CatalogPlatform, IntegrationStatus } from '@/lib/research/platform-types';
import { PREDEFINED_PLATFORMS, type PredefinedPlatform } from '@/lib/research/platform-definitions';

const STATUS_OPTIONS: { id: IntegrationStatus | 'all'; label: string }[] = [
  { id: 'all', label: 'All statuses' },
  { id: 'operational', label: 'Operational' },
  { id: 'awaiting', label: 'Awaiting configuration' },
  { id: 'approval_required', label: 'Approval required' },
  { id: 'unavailable', label: 'Unavailable' },
];

function StatusBadge({ status }: { status: IntegrationStatus }) {
  const tone =
    status === 'operational' ? 'bg-emerald-50 text-emerald-700'
      : status === 'awaiting' ? 'bg-amber-50 text-amber-700'
        : status === 'approval_required' ? 'bg-sky-50 text-sky-700'
          : 'bg-slate-100 text-slate-500';
  const label = STATUS_OPTIONS.find((item) => item.id === status)?.label || status;
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${tone}`}>{label}</span>;
}

type ConfirmAction =
  | { kind: 'toggle'; row: CatalogPlatform }
  | { kind: 'add'; code: string; name: string }
  | null;

export default function PlatformManagementBoard() {
  const { platforms, loading, error, setPlatforms } = useResearchPlatforms({ admin: true, enabledOnly: false });
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<IntegrationStatus | 'all'>('all');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState('');
  const [adding, setAdding] = useState(false);
  const [catalog, setCatalog] = useState<(PredefinedPlatform & { configured?: boolean })[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmAction>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return platforms.filter((row) => {
      if (statusFilter !== 'all' && row.integration_status !== statusFilter) return false;
      if (!q) return true;
      return [row.name, row.code, row.category, row.description || ''].some((value) => value.toLowerCase().includes(q));
    });
  }, [platforms, query, statusFilter]);

  const openAdd = async () => {
    setAdding(true);
    setFormError('');
    setMessage('');
    setCatalogLoading(true);
    try {
      const body = await yt('platforms/catalog');
      const rows = Array.isArray(body?.rows) ? body.rows : PREDEFINED_PLATFORMS.map((row) => ({ ...row, configured: platforms.some((item) => item.code === row.code) }));
      setCatalog(rows);
    } catch (err) {
      setCatalog(PREDEFINED_PLATFORMS.map((row) => ({ ...row, configured: platforms.some((item) => item.code === row.code) })));
      setFormError(err instanceof Error ? err.message : 'Could not load platform catalog');
    } finally {
      setCatalogLoading(false);
    }
  };

  const patch = async (row: CatalogPlatform, body: Record<string, unknown>) => {
    setBusy(row.code);
    setFormError('');
    setMessage('');
    try {
      const saved = await yt(`platforms/${row.code}`, { method: 'PATCH', body: JSON.stringify(body) });
      setPlatforms((current) => current.map((item) => (item.code === row.code ? { ...item, ...saved } : item)));
      setMessage(`${saved.name || row.name} updated.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not update platform');
    } finally {
      setBusy('');
    }
  };

  const addPlatform = async (code: string) => {
    setBusy(`add:${code}`);
    setFormError('');
    setMessage('');
    try {
      const saved = await yt('platforms', { method: 'POST', body: JSON.stringify({ code }) });
      setPlatforms((current) => [...current.filter((item) => item.code !== saved.code), saved].sort((a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name)));
      setAdding(false);
      setMessage(`${saved.name} added. Configure credentials next.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not add platform');
    } finally {
      setBusy('');
    }
  };

  const runConfirm = async () => {
    if (!confirm) return;
    const action = confirm;
    setConfirm(null);
    if (action.kind === 'toggle') {
      await patch(action.row, { enabled: !action.row.enabled });
      return;
    }
    await addPlatform(action.code);
  };

  return (
    <div className="w-full space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-bricolage text-3xl font-bold tracking-tight text-slate-900">Platform Management</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Configure and manage social media platforms, API integrations, and research capabilities.
          </p>
        </div>
        <button type="button" className={partnerBtnPrimary} onClick={() => void openAdd()}>
          <Icon name="PlusIcon" size={16} /> Add Platform
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-[16rem] flex-1">
          <Icon name="MagnifyingGlassIcon" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            className={`${partnerInput} pl-9`}
            placeholder="Search platforms"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <select
          className={`${partnerInput} w-full sm:w-56`}
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value as IntegrationStatus | 'all')}
        >
          {STATUS_OPTIONS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </div>

      {error ? <AdminAlert variant="error">{error}</AdminAlert> : null}
      {formError ? <AdminAlert variant="error">{formError}</AdminAlert> : null}
      {message ? <AdminAlert>{message}</AdminAlert> : null}

      {adding ? (
        <section className="rounded-[28px] border border-slate-100 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Select a recognized platform</h2>
              <p className="mt-1 text-sm text-slate-500">Only predefined platforms can be configured. Custom names are not allowed.</p>
            </div>
            <button type="button" className={partnerBtnSecondary} onClick={() => setAdding(false)}>Close</button>
          </div>
          {catalogLoading ? <p className="mt-4 text-sm text-slate-500">Loading catalog…</p> : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {catalog.map((row) => {
                const disabled = Boolean(row.configured);
                return (
                  <button
                    key={row.code}
                    type="button"
                    disabled={disabled || busy.startsWith('add:')}
                    onClick={() => setConfirm({ kind: 'add', code: row.code, name: row.name })}
                    className={`rounded-2xl border p-4 text-left transition ${
                      disabled
                        ? 'cursor-not-allowed border-slate-100 bg-slate-50 opacity-60'
                        : 'border-slate-200 bg-white hover:border-violet-300 hover:bg-violet-50/40'
                    }`}
                  >
                    <PlatformLogo platform={row.icon_key || row.code} className="h-10 w-10" />
                    <p className="mt-3 text-sm font-semibold text-slate-900">{row.name}</p>
                    <p className="mt-1 text-xs leading-5 text-slate-500">{row.description}</p>
                    <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      {disabled ? 'Already configured' : row.implemented ? 'Ready to configure' : 'Integration pending'}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      <section className="overflow-hidden rounded-[28px] border border-slate-100 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="px-5 py-3">Platform</th>
                <th className="px-4 py-3">Integration</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={4} className="px-5 py-10 text-slate-500">Loading platforms…</td></tr>
              ) : filtered.length ? filtered.map((row) => (
                <tr key={row.id} className="border-b border-slate-100 align-middle last:border-0">
                  <td className="px-5 py-4">
                    <div className="flex items-start gap-3">
                      <PlatformLogo platform={row.icon_key || row.code} className="h-10 w-10 shrink-0" />
                      <div>
                        <p className="font-semibold text-slate-900">{row.name}</p>
                        <p className="text-xs text-slate-400">{row.code}</p>
                        <p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">{row.description}</p>
                        {!row.implemented ? <p className="mt-1 text-[11px] font-semibold text-amber-600">Integration not shipped</p> : null}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-4"><StatusBadge status={row.integration_status} /></td>
                  <td className="px-4 py-4">
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${row.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                      {row.enabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex flex-wrap justify-end gap-2">
                      <Link href={`/settings/platforms/${row.code}`} className={partnerBtnSecondary}>
                        View
                      </Link>
                      <button
                        type="button"
                        className={partnerBtnSecondary}
                        disabled={busy === row.code}
                        onClick={() => setConfirm({ kind: 'toggle', row })}
                      >
                        {busy === row.code ? 'Updating…' : row.enabled ? 'Disable' : 'Enable'}
                      </button>
                    </div>
                  </td>
                </tr>
              )) : (
                <tr><td colSpan={4} className="px-5 py-10 text-slate-500">No configured platforms match this filter. Click Add Platform to start.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {confirm ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            {confirm.kind === 'toggle' ? (
              <>
                <h2 className="font-bricolage text-lg font-semibold text-slate-900">
                  {confirm.row.enabled ? 'Disable platform?' : 'Enable platform?'}
                </h2>
                <p className="mt-2 text-sm text-slate-500">
                  {confirm.row.enabled
                    ? `${confirm.row.name} will be hidden from new project and research selection.`
                    : `${confirm.row.name} will become available for new project and research selection.`}
                </p>
              </>
            ) : (
              <>
                <h2 className="font-bricolage text-lg font-semibold text-slate-900">Add platform?</h2>
                <p className="mt-2 text-sm text-slate-500">
                  Add <span className="font-semibold text-slate-800">{confirm.name}</span> to Platform Management so you can configure credentials and capabilities.
                </p>
              </>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className={partnerBtnSecondary} onClick={() => setConfirm(null)}>Cancel</button>
              <button
                type="button"
                className={partnerBtnPrimary}
                disabled={Boolean(busy)}
                onClick={() => void runConfirm()}
              >
                {confirm.kind === 'toggle' ? (confirm.row.enabled ? 'Disable' : 'Enable') : 'Add platform'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
