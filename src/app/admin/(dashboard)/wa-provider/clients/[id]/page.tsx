'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import Icon from '@/components/ui/AppIcon';
import { clientHref, useClientWorkspace } from '@/components/admin/wa-provider/client-workspace-context';
import { StatusPill, WaButton, WaSelect, when } from '@/components/admin/wa-provider/ProviderUi';

const SECTIONS = [
  ['', 'Overview'],
  ['phones', 'Numbers'],
  ['templates', 'Templates'],
  ['messages', 'Messages'],
  ['inbox', 'Inbox'],
  ['analytics', 'Analytics'],
];

export default function ClientWorkspaceOverview() {
  const workspace = useClientWorkspace();
  const data = workspace?.data;
  const client = data?.client;
  const stats = data?.rangeStats || { sent: 0, delivered: 0, read: 0, failed: 0 };
  const total = stats.sent || 0;
  const pct = (value: number) => (total ? Math.round((value / total) * 100) : 0);
  const slices = total
    ? [
        { name: 'Delivered', value: stats.delivered, color: '#10b981' },
        { name: 'Read', value: Math.max(stats.read, 0), color: '#6d4aff' },
        { name: 'Failed', value: stats.failed, color: '#f43f5e' },
      ].filter((slice) => slice.value > 0)
    : [{ name: 'None', value: 1, color: '#ece9f6' }];
  const phone = data?.phones?.[0]?.display_phone_number || '—';
  const actions = [
    data?.actions.phone ? { href: 'phones', title: 'Add Phone Number', detail: 'Connect a new WhatsApp number', icon: 'PhoneIcon' } : null,
    data?.actions.template ? { href: 'templates/new', title: 'Create Template', detail: 'Set up message templates', icon: 'DocumentDuplicateIcon' } : null,
    data?.actions.message ? { href: 'inbox', title: 'Send Message', detail: 'Reply from this client inbox', icon: 'PaperAirplaneIcon' } : null,
    { href: 'contacts', title: 'View Contacts', detail: 'People who messaged this account', icon: 'UsersIcon' },
  ].filter(Boolean) as { href: string; title: string; detail: string; icon: string }[];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <nav className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
            <span>Customer Engagement</span>
            <Icon name="ChevronRightIcon" size={12} />
            <Link href="/admin/wa-provider/clients" className="hover:text-[#6d4aff]">Clients</Link>
            <Icon name="ChevronRightIcon" size={12} />
            <span className="font-medium text-slate-600">{client?.name || 'Client'}</span>
          </nav>
          <h1 className="text-[26px] font-semibold tracking-tight text-slate-900">{client?.name || 'Client workspace'}</h1>
          <p className="mt-1 text-sm text-slate-500">This workspace shows only this client’s WhatsApp accounts, numbers, templates, and messages.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <WaButton
            variant="ghost"
            disabled={workspace?.loading}
            onClick={async () => {
              if (!workspace?.clientId) return;
              await fetch(`/api/admin/wa-provider/clients/${workspace.clientId}/sync`, { method: 'POST' });
              workspace.reload();
            }}
          >
            <Icon name="ArrowPathIcon" size={16} /> Sync Meta
          </WaButton>
          {data?.actions.message ? <WaButton href={clientHref(workspace?.clientId || '', 'inbox')}><Icon name="PaperAirplaneIcon" size={16} /> Send Message</WaButton> : null}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        <Info label="Platform Health" value={<StatusPill value={client?.platform_health || 'Unknown'} />} />
        <Info label="Onboarding" value={<StatusPill value={client?.onboarding_status || 'Unknown'} />} />
        <Info label="Meta Connection" value={<StatusPill value={client?.meta_connection_status || 'Disconnected'} />} />
        <Info label="Primary Number" value={<span className="text-sm font-semibold text-slate-800">{phone}</span>} />
        <Info label="Last Sync" value={<span className="text-sm font-semibold text-slate-800">{when(client?.last_synced_at)}</span>} />
      </div>

      <div className="flex gap-4 overflow-x-auto border-b border-[#ece9f6]">
        {SECTIONS.map(([feature, label]) => {
          const href = clientHref(workspace?.clientId || '', feature);
          const active = feature === '';
          return (
            <Link key={label} href={href} className={`whitespace-nowrap border-b-2 pb-2 text-sm font-semibold ${active ? 'border-[#6d4aff] text-[#6d4aff]' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
              {label}
            </Link>
          );
        })}
      </div>

      {workspace?.loading && !data ? <div className="h-28 animate-pulse rounded-2xl bg-white" /> : null}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Sent" value={stats.sent} icon="PaperAirplaneIcon" tone="bg-[#f4f1ff] text-[#6d4aff]" />
        <Stat label="Delivered" value={stats.delivered} icon="CheckCircleIcon" tone="bg-emerald-50 text-emerald-600" />
        <Stat label="Read" value={stats.read} icon="EyeIcon" tone="bg-sky-50 text-sky-600" />
        <Stat label="Failed" value={stats.failed} icon="XCircleIcon" tone="bg-rose-50 text-rose-500" />
      </div>

      <div className="grid gap-3 xl:grid-cols-5">
        <section className="rounded-2xl border border-[#ece9f6] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] xl:col-span-3">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">Message Activity</h2>
            <WaSelect
              label=""
              value={workspace?.range || 'last_30'}
              onChange={(value) => workspace?.setRange(value)}
              options={[
                { value: 'last_7', label: 'Last 7 Days' },
                { value: 'last_30', label: 'Last 30 Days' },
                { value: 'this_month', label: 'This Month' },
                { value: 'previous_month', label: 'Previous Month' },
              ]}
            />
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.series || []}>
                <CartesianGrid stroke="#f1eff7" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#cbd5e1" />
                <YAxis tick={{ fontSize: 11 }} stroke="#cbd5e1" allowDecimals={false} />
                <Tooltip />
                <Line type="monotone" dataKey="sent" stroke="#6d4aff" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="rounded-2xl border border-[#ece9f6] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] xl:col-span-2">
          <h2 className="text-sm font-semibold text-slate-900">Conversation Status</h2>
          <div className="mt-2 grid grid-cols-2 items-center gap-2">
            <div className="relative h-40">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={slices} dataKey="value" innerRadius={48} outerRadius={68} paddingAngle={2} stroke="none">
                    {slices.map((slice) => <Cell key={slice.name} fill={slice.color} />)}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-semibold text-slate-900">{total}</span>
                <span className="text-[11px] text-slate-400">Total</span>
              </div>
            </div>
            <ul className="space-y-2 text-xs text-slate-600">
              <li className="flex items-center justify-between gap-2"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-emerald-500" /> Delivered</span><span>{stats.delivered} · {pct(stats.delivered)}%</span></li>
              <li className="flex items-center justify-between gap-2"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#6d4aff]" /> Read</span><span>{stats.read} · {pct(stats.read)}%</span></li>
              <li className="flex items-center justify-between gap-2"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-rose-500" /> Failed</span><span>{stats.failed} · {pct(stats.failed)}%</span></li>
            </ul>
          </div>
        </section>
      </div>

      <div className="grid gap-3 xl:grid-cols-5">
        <section className="rounded-2xl border border-[#ece9f6] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] xl:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Activity</h2>
            <Link href={clientHref(workspace?.clientId || '', 'audit')} className="text-xs font-semibold text-[#6d4aff]">View All</Link>
          </div>
          <ul className="space-y-3">
            {(data?.activity || []).map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-3">
                <div className="flex gap-2.5">
                  <span className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-[#f4f1ff] text-[#6d4aff]">
                    <Icon name="CheckCircleIcon" size={16} />
                  </span>
                  <div>
                    <p className="text-sm font-medium capitalize text-slate-800">{item.title}</p>
                    <p className="text-xs text-slate-400">{item.detail}</p>
                  </div>
                </div>
                <time className="shrink-0 text-[11px] text-slate-400">{when(item.at)}</time>
              </li>
            ))}
            {!data?.activity?.length ? <li className="text-sm text-slate-500">No activity for this client yet.</li> : null}
          </ul>
        </section>
        <section className="rounded-2xl border border-[#ece9f6] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] xl:col-span-2">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Quick Actions</h2>
          <div className="grid grid-cols-2 gap-2">
            {actions.map((action) => (
              <Link key={action.title} href={clientHref(workspace?.clientId || '', action.href)} className="rounded-2xl border border-[#f1eff7] p-3 hover:border-[#ddd6ff] hover:bg-[#faf9ff]">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#f4f1ff] text-[#6d4aff]">
                  <Icon name={action.icon} size={16} />
                </span>
                <p className="mt-2 text-sm font-semibold text-slate-900">{action.title}</p>
                <p className="text-[11px] text-slate-400">{action.detail}</p>
              </Link>
            ))}
          </div>
          {!actions.length ? <p className="text-sm text-slate-500">Your role can view this workspace. Changes need a higher permission.</p> : null}
        </section>
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-2xl border border-[#ece9f6] bg-white px-3 py-3">
      <p className="text-[11px] font-medium text-slate-400">{label}</p>
      <div className="mt-1">{value}</div>
    </div>
  );
}

function Stat({ label, value, icon, tone }: { label: string; value: number; icon: string; tone: string }) {
  return (
    <div className="rounded-2xl border border-[#ece9f6] bg-white px-4 py-4">
      <span className={`flex h-8 w-8 items-center justify-center rounded-full ${tone}`}>
        <Icon name={icon} size={16} />
      </span>
      <p className="mt-3 text-xs text-slate-500">{label}</p>
      <p className="text-2xl font-semibold text-slate-900">{value}</p>
    </div>
  );
}
