'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import AdminAlert from '@/components/admin/AdminAlert';
import MetaPlatformConfig from '@/components/admin/youtube/platform-config/MetaPlatformConfig';
import PendingPlatformConfig from '@/components/admin/youtube/platform-config/PendingPlatformConfig';
import YouTubePlatformConfig from '@/components/admin/youtube/platform-config/YouTubePlatformConfig';
import { yt } from '@/components/admin/youtube/YoutubeFrame';
import { PlatformLogo } from '@/components/marketing/BrandIcons';
import { partnerBtnPrimary, partnerBtnSecondary, partnerInput } from '@/components/partner/PartnerUi';
import Icon from '@/components/ui/AppIcon';
import { predefinedPlatform } from '@/lib/research/platform-definitions';
import type { CatalogPlatform, IntegrationStatus } from '@/lib/research/platform-types';

const STATUS_OPTIONS: { id: IntegrationStatus; label: string }[] = [
  { id: 'operational', label: 'Operational' },
  { id: 'awaiting', label: 'Awaiting configuration' },
  { id: 'approval_required', label: 'Approval required' },
  { id: 'unavailable', label: 'Unavailable' },
];

export default function PlatformConfigurePage({ code }: { code: string }) {
  const router = useRouter();
  const definition = predefinedPlatform(code);
  const [row, setRow] = useState<CatalogPlatform | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    yt('platforms')
      .then((body) => {
        if (cancelled) return;
        const rows = Array.isArray(body?.rows) ? body.rows as CatalogPlatform[] : [];
        const match = rows.find((item) => item.code === code) || null;
        setRow(match);
        if (!match) setError('Platform is not configured yet. Add it from Platform Management first.');
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load platform');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [code]);

  const saveGeneral = async () => {
    if (!row) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const saved = await yt(`platforms/${row.code}`, {
        method: 'PATCH',
        body: JSON.stringify({
          description: row.description,
          enabled: row.enabled,
          integration_status: row.integration_status,
          search_capability: row.search_capability,
          direct_link_capability: row.direct_link_capability,
          competitor_research_capability: row.competitor_research_capability,
          content_fetch_capability: row.content_fetch_capability,
          display_order: row.display_order,
        }),
      });
      setRow({ ...row, ...saved });
      setMessage('General settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save settings');
    } finally {
      setBusy(false);
    }
  };

  const removePlatform = async () => {
    if (!row) return;
    setDeleting(true);
    setError('');
    setMessage('');
    try {
      await yt(`platforms/${row.code}`, { method: 'DELETE' });
      setConfirmDelete(false);
      router.push('/settings/platforms');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove platform');
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <p className="text-sm text-slate-500">Loading platform…</p>;

  return (
    <div className="w-full space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/settings/platforms" className="inline-flex items-center gap-1 text-sm font-medium text-violet-700 hover:text-violet-900">
            <Icon name="ArrowLeftIcon" size={14} /> Platform Management
          </Link>
          <div className="mt-3 flex items-center gap-3">
            <PlatformLogo platform={definition?.icon_key || code} className="h-12 w-12" />
            <div>
              <h1 className="font-bricolage text-3xl font-bold tracking-tight text-slate-900">{definition?.name || code}</h1>
              <p className="mt-1 text-sm text-slate-500">{definition?.description || row?.description || 'Platform configuration'}</p>
            </div>
          </div>
        </div>
        <Link href="/settings/platforms" className={partnerBtnSecondary}>Back to listing</Link>
      </div>

      {error ? <AdminAlert variant="error">{error}</AdminAlert> : null}
      {message ? <AdminAlert>{message}</AdminAlert> : null}

      {row ? (
        <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900">General Settings</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <label className="text-sm font-medium">
              Platform name
              <input className={`${partnerInput} mt-1.5`} value={row.name} readOnly />
            </label>
            <label className="text-sm font-medium">
              Platform code
              <input className={`${partnerInput} mt-1.5`} value={row.code} readOnly />
            </label>
            <label className="text-sm font-medium">
              Category
              <input className={`${partnerInput} mt-1.5`} value={row.category} readOnly />
            </label>
            <label className="text-sm font-medium md:col-span-2 xl:col-span-3">
              Description
              <textarea className={`${partnerInput} mt-1.5 min-h-[4.5rem]`} value={row.description || ''} onChange={(event) => setRow({ ...row, description: event.target.value })} />
            </label>
            <label className="text-sm font-medium">
              Integration status
              <select className={`${partnerInput} mt-1.5`} value={row.integration_status} onChange={(event) => setRow({ ...row, integration_status: event.target.value as IntegrationStatus })}>
                {STATUS_OPTIONS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">
              Display order
              <input className={`${partnerInput} mt-1.5`} type="number" value={row.display_order} onChange={(event) => setRow({ ...row, display_order: Number(event.target.value) || 100 })} />
            </label>
            <label className="flex items-center gap-2 text-sm font-medium pt-8">
              <input type="checkbox" checked={row.enabled} onChange={(event) => setRow({ ...row, enabled: event.target.checked })} />
              Enabled for new project / research selection
            </label>
          </div>
          <div className="mt-4 flex flex-wrap gap-3 text-sm text-slate-600">
            {([
              ['search_capability', 'Account search'],
              ['direct_link_capability', 'Direct URL'],
              ['competitor_research_capability', 'Competitor research'],
              ['content_fetch_capability', 'Content import'],
            ] as const).map(([key, label]) => (
              <label key={key} className="inline-flex items-center gap-2">
                <input type="checkbox" checked={Boolean(row[key])} onChange={(event) => setRow({ ...row, [key]: event.target.checked })} />
                {label}
              </label>
            ))}
          </div>
          <div className="mt-4">
            <button type="button" className={partnerBtnPrimary} disabled={busy} onClick={() => void saveGeneral()}>
              {busy ? 'Saving…' : 'Save general settings'}
            </button>
          </div>
        </section>
      ) : null}

      {code === 'youtube' ? <YouTubePlatformConfig /> : null}
      {code === 'facebook' || code === 'instagram' || code === 'meta_ads' ? <MetaPlatformConfig variant={code} /> : null}
      {code === 'linkedin' ? (
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-slate-900">LinkedIn Application</h2>
            <p className="mt-2 text-sm text-slate-600">
              Client ID / Client Secret and organization OAuth will live here once LinkedIn partner approvals and API wiring are complete.
            </p>
            <p className="mt-2 text-sm font-semibold text-amber-700">Disable functionality requiring unavailable LinkedIn API approvals.</p>
          </section>
          <PendingPlatformConfig code={code} />
        </div>
      ) : null}
      {['google_ads', 'whatsapp', 'x', 'tiktok', 'pinterest'].includes(code) ? <PendingPlatformConfig code={code} /> : null}

      {row ? (
        <section className="rounded-2xl border border-rose-200 bg-rose-50/40 p-5 shadow-sm">
          <h2 className="font-semibold text-rose-900">Danger zone</h2>
          <p className="mt-1 text-sm text-rose-700/80">
            Remove this platform configuration from Platform Management. Existing project accounts and research stay intact.
          </p>
          <button
            type="button"
            className="mt-4 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            disabled={deleting}
            onClick={() => setConfirmDelete(true)}
          >
            Delete platform
          </button>
        </section>
      ) : null}

      {confirmDelete && row ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            <h2 className="font-bricolage text-lg font-semibold text-slate-900">Delete platform?</h2>
            <p className="mt-2 text-sm text-slate-500">
              Remove <span className="font-semibold text-slate-800">{row.name}</span> configuration? Existing project accounts and research stay intact.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className={partnerBtnSecondary} disabled={deleting} onClick={() => setConfirmDelete(false)}>Cancel</button>
              <button
                type="button"
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                disabled={deleting}
                onClick={() => void removePlatform()}
              >
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
