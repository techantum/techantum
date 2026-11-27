'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Icon from '@/components/ui/AppIcon';
import { ClientWorkspaceContext, clientHref, type WorkspacePayload } from './client-workspace-context';
import { WaAvatar } from './ProviderUi';

const NAV = [
  { feature: '', label: 'Overview', icon: 'HomeIcon' },
  { feature: 'wabas', label: 'WhatsApp Accounts', icon: 'BuildingOffice2Icon' },
  { feature: 'phones', label: 'Phone Numbers', icon: 'PhoneIcon' },
  { feature: 'templates', label: 'Templates', icon: 'DocumentDuplicateIcon' },
  { feature: 'messages', label: 'Messages', icon: 'ChatBubbleLeftRightIcon' },
  { feature: 'inbox', label: 'Inbox', icon: 'InboxIcon', badge: 'conversations' as const },
  { feature: 'contacts', label: 'Contacts', icon: 'UsersIcon' },
  { feature: 'analytics', label: 'Analytics', icon: 'ChartBarIcon' },
  { feature: 'quality', label: 'Quality & Health', icon: 'ShieldCheckIcon' },
  { feature: 'alerts', label: 'Alerts', icon: 'BellAlertIcon', badge: 'openAlerts' as const },
  { feature: 'webhooks', label: 'Webhooks', icon: 'CodeBracketIcon' },
  { feature: 'api-logs', label: 'API Logs', icon: 'CommandLineIcon' },
  { feature: 'audit', label: 'Audit Logs', icon: 'ClipboardDocumentCheckIcon' },
  { feature: 'settings', label: 'Settings', icon: 'Cog6ToothIcon' },
];

export default function ClientWorkspaceFrame({ clientId, children }: { clientId: string; children: ReactNode }) {
  const pathname = usePathname() || '';
  const [data, setData] = useState<WorkspacePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState('last_30');
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState('');

  const reload = useCallback(() => {
    setLoading(true);
    fetch(`/api/admin/wa-provider/clients/${clientId}?view=workspace&range=${range}`)
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || 'Could not open this client');
        setData(body);
        setNotice('');
      })
      .catch((err) => setNotice(err instanceof Error ? err.message : 'Could not open this client'))
      .finally(() => setLoading(false));
  }, [clientId, range]);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const client = data?.client;
  const base = clientHref(clientId);

  const setStatus = async (status: string) => {
    if (['SUSPENDED', 'ARCHIVED'].includes(status) && !window.confirm(`Change this client to ${status.toLowerCase()}? Existing messages and templates stay stored.`)) return;
    await fetch(`/api/admin/wa-provider/clients/${clientId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    reload();
  };

  return (
    <ClientWorkspaceContext.Provider value={{ clientId, data, loading, range, setRange, reload }}>
      <div className="-mx-4 -my-5 flex min-h-[calc(100vh-4rem)] bg-[#f7f6fb] sm:-mx-6 lg:-mx-8">
        {open ? <button type="button" className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden" aria-label="Close client menu" onClick={() => setOpen(false)} /> : null}
        <aside className={`${open ? 'flex' : 'hidden'} fixed bottom-0 top-16 z-40 w-[248px] shrink-0 flex-col overflow-y-auto border-r border-[#ece9f6] bg-white lg:sticky lg:top-16 lg:z-auto lg:flex lg:h-[calc(100vh-4rem)]`}>
          <div className="px-3 pb-2 pt-4">
            <Link href="/admin/wa-provider/clients" className="inline-flex items-center gap-1.5 px-2 text-xs font-medium text-slate-500 hover:text-[#6d4aff]">
              <Icon name="ArrowLeftIcon" size={14} /> All Clients
            </Link>
            <div className="mt-3 rounded-2xl border border-[#f1eff7] p-3">
              <div className="flex items-center gap-2.5">
                {client?.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={client.logo_url} alt="" className="h-9 w-9 rounded-full object-cover" />
                ) : (
                  <WaAvatar name={client?.name || 'Client'} />
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{client?.name || 'Client workspace'}</p>
                  <p className="truncate text-[11px] text-slate-400">{client?.phone || client?.meta_business_id || 'Workspace'}</p>
                </div>
              </div>
              <label className="mt-3 flex items-center">
                <select
                  value={client?.status || 'ONBOARDING'}
                  onChange={(event) => void setStatus(event.target.value)}
                  className="rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 outline-none"
                  aria-label="Client status"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="ONBOARDING">Onboarding</option>
                  <option value="ATTENTION">Attention</option>
                  <option value="SUSPENDED">Suspended</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="ARCHIVED">Archived</option>
                </select>
              </label>
            </div>
          </div>
          <nav className="flex-1 space-y-0.5 px-3 pb-4" aria-label="Client workspace">
            {NAV.map((item) => {
              const href = clientHref(clientId, item.feature);
              const active = item.feature ? pathname === href || pathname.startsWith(`${href}/`) : pathname === base;
              const count = item.badge && data ? data[item.badge] : 0;
              return (
                <Link
                  key={item.label}
                  href={href}
                  className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium ${active ? 'bg-[#f3efff] text-[#6d4aff]' : 'text-slate-600 hover:bg-[#faf9fd]'}`}
                  aria-current={active ? 'page' : undefined}
                >
                  <Icon name={item.icon} size={16} />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {count ? <span className={`rounded-full px-1.5 text-[10px] font-semibold ${active ? 'bg-white text-[#6d4aff]' : 'bg-[#f3efff] text-[#6d4aff]'}`}>{count}</span> : null}
                </Link>
              );
            })}
          </nav>
          <div className="m-3 rounded-2xl bg-[#f4f1ff] p-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-emerald-600">
              <Icon name="ChatBubbleLeftRightIcon" size={18} />
            </span>
            <p className="mt-3 text-sm font-semibold text-slate-900">WhatsApp Business</p>
            <p className="mt-1 text-[11px] leading-4 text-slate-500">Accounts, numbers, templates, and messages for this client.</p>
          </div>
        </aside>
        <div className="min-w-0 flex-1 px-4 py-5 sm:px-6">
          <button type="button" className="mb-3 inline-flex items-center gap-2 rounded-xl border border-[#e7e4f2] bg-white px-3 py-2 text-sm font-semibold text-slate-700 lg:hidden" onClick={() => setOpen(true)}>
            <Icon name="Bars3Icon" size={16} /> Client menu
          </button>
          {notice ? <p className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{notice}</p> : null}
          {children}
        </div>
      </div>
    </ClientWorkspaceContext.Provider>
  );
}
