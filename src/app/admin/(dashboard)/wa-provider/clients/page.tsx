'use client';

import { useEffect, useMemo, useState } from 'react';
import Icon from '@/components/ui/AppIcon';
import { ProviderLink, ProviderShell, ProviderTable, StatusPill, Td, WaAvatar, WaButton, WaPage, WaPanel, WaSearch, WaSelect, WaStats, when } from '@/components/admin/wa-provider/ProviderUi';

type ClientRow = {
  id: string;
  name: string;
  contact_name?: string;
  email?: string;
  phone?: string;
  phone_count: number;
  waba_count: number;
  platform_health: string;
  messages_this_month: number;
  meta_connection_status?: string;
  onboarding_status?: string;
  status: string;
  business_category?: string;
  created_at?: string;
  last_synced_at?: string | null;
};

export default function WaClientsPage() {
  const [q, setQ] = useState('');
  const [connection, setConnection] = useState('ALL');
  const [onboarding, setOnboarding] = useState('ALL');
  const [health, setHealth] = useState('ALL');
  const [sort, setSort] = useState('created');
  const [page, setPage] = useState(1);
  const [menu, setMenu] = useState('');
  const [rows, setRows] = useState<ClientRow[]>([]);
  const [error, setError] = useState('');
  const [onboardUrls, setOnboardUrls] = useState<{ zeroIntegration?: string; hostedEmbeddedSignup?: string }>({});
  const [copied, setCopied] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [syncNote, setSyncNote] = useState('');

  const load = () => {
    fetch(`/api/admin/wa-provider/clients?q=${encodeURIComponent(q)}&status=ALL&pageSize=100&sort=${sort === 'name' ? 'name' : 'created'}`)
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || 'Failed to load clients');
        setRows(body.rows || []);
        setError('');
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed'));
  };

  useEffect(() => {
    fetch('/api/public/wa-onboard/config', { cache: 'no-store' })
      .then((res) => res.json())
      .then((body) => {
        const origin = window.location.origin;
        const hostedPath = body.flows?.hostedEmbeddedSignup as string | undefined;
        setOnboardUrls({
          zeroIntegration: body.urls?.zeroIntegration,
          hostedEmbeddedSignup: hostedPath ? `${origin}${hostedPath}` : body.urls?.hostedEmbeddedSignup,
        });
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(load, 200);
    return () => window.clearTimeout(timer);
  }, [q, sort]);

  const copy = async (label: string, value?: string) => {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    setCopied(label);
    window.setTimeout(() => setCopied(''), 2000);
  };

  const syncShared = async () => {
    setSyncing(true);
    setSyncNote('');
    try {
      const res = await fetch('/api/admin/wa-provider/clients/sync-shared', { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not sync shared accounts');
      const created = (body.rows || []).filter((row: { created?: boolean }) => row.created).length;
      setSyncNote(created ? `Imported ${created} shared WhatsApp account${created === 1 ? '' : 's'}.` : body.error || 'Meta has not shared any new WhatsApp accounts yet.');
      load();
    } catch (err) {
      setSyncNote(err instanceof Error ? err.message : 'Could not sync shared accounts');
    } finally {
      setSyncing(false);
    }
  };

  const filtered = useMemo(() => {
    return rows.filter((row) => {
      const link = (row.meta_connection_status || '').toUpperCase();
      const rowHealth = (row.platform_health || 'UNKNOWN').toUpperCase();
      if (connection === 'CONNECTED' && link !== 'CONNECTED') return false;
      if (connection === 'DISCONNECTED' && link !== 'DISCONNECTED') return false;
      if (connection === 'RESTRICTED' && !['RESTRICTED', 'BANNED'].includes(link)) return false;
      if (connection === 'PENDING' && !['PENDING', 'AUTHORIZED', 'WABA_LINKED', 'ONBOARDING'].includes(link)) return false;
      if (health !== 'ALL' && rowHealth !== health) return false;
      if (onboarding !== 'ALL' && (row.onboarding_status || '').toUpperCase() !== onboarding) return false;
      return true;
    });
  }, [rows, connection, health, onboarding]);
  const pageSize = 8;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);

  const monthAgo = Date.now() - 31 * 86400000;
  const addedThisMonth = rows.filter((row) => row.created_at && new Date(row.created_at).getTime() >= monthAgo).length;
  const connected = rows.filter((row) => row.meta_connection_status === 'CONNECTED').length;
  const inProgress = rows.filter((row) => row.status === 'ONBOARDING' || ['AUTHORIZED', 'WABA_LINKED'].includes(row.meta_connection_status || '')).length;
  const needsAction = rows.filter((row) => ['ATTENTION', 'CRITICAL'].includes(row.platform_health) || row.status === 'ATTENTION').length;

  const download = () => {
    const header = 'Client,Contact,Email,Phone,Numbers,Health,Messages,Status,Onboarded';
    const lines = visible.map((row) => [row.name, row.contact_name || '', row.email || '', row.phone || '', row.phone_count, row.platform_health, row.messages_this_month, row.meta_connection_status || row.status, row.created_at || ''].map((value) => `"${String(value).replace(/"/g, '""')}"`).join(','));
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'whatsapp-clients.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <ProviderShell>
      <WaPage
        title="Onboarded Clients"
        description="Manage client onboarding, integration links, and WhatsApp Business setup."
        icon="BuildingOffice2Icon"
        action={<WaButton href="/admin/wa-provider/onboard">+ Onboard Client</WaButton>}
      />
      <WaStats
        items={[
          { label: 'Total Clients', value: rows.length, hint: addedThisMonth ? `+${addedThisMonth} this month` : undefined, icon: 'UserGroupIcon', tone: 'violet' },
          { label: 'Connected', value: connected, icon: 'ChatBubbleLeftRightIcon', tone: 'green' },
          { label: 'In Progress', value: inProgress, icon: 'ClockIcon', tone: 'amber' },
          { label: 'Needs Action', value: needsAction, icon: 'ExclamationCircleIcon', tone: 'rose' },
        ]}
      />
      <WaPanel title="Client onboarding links" description="Share the appropriate link with clients based on their setup requirement." icon="LinkIcon">
        <div className="grid gap-3 lg:grid-cols-2">
          <LinkCard
            title="Zero Integration Onboarding"
            description="Client finishes WhatsApp Business app setup on Meta. No redirect back."
            url={onboardUrls.zeroIntegration}
            copied={copied === 'zero'}
            onCopy={() => void copy('zero', onboardUrls.zeroIntegration)}
          />
          <LinkCard
            title="Meta-hosted Embedded Signup"
            description="Client selects the existing WhatsApp account and its phone numbers, then returns to Techantum."
            url={onboardUrls.hostedEmbeddedSignup}
            copied={copied === 'hosted'}
            featured
            onCopy={() => void copy('hosted', onboardUrls.hostedEmbeddedSignup)}
          />
        </div>
      </WaPanel>
      <WaPanel
        title="Client Directory"
        description="View, manage, and track the status of all onboarded clients."
        icon="BuildingOffice2Icon"
        action={
          <>
            <WaButton variant="ghost" onClick={download}>
              <Icon name="ArrowDownTrayIcon" size={16} /> Download
            </WaButton>
            <WaButton variant="ghost" onClick={() => void syncShared()} disabled={syncing}>
              <Icon name="ArrowUpTrayIcon" size={16} /> {syncing ? 'Importing…' : 'Import Clients'}
            </WaButton>
          </>
        }
      >
        <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center">
          <WaSearch value={q} onChange={(value) => { setPage(1); setQ(value); }} placeholder="Search by client name, email, or phone..." />
          <WaSelect label="Connection:" value={connection} onChange={(value) => { setPage(1); setConnection(value); }} options={[{ value: 'ALL', label: 'All' }, { value: 'CONNECTED', label: 'Connected' }, { value: 'PENDING', label: 'Pending' }, { value: 'DISCONNECTED', label: 'Disconnected' }, { value: 'RESTRICTED', label: 'Restricted' }]} />
          <WaSelect label="Onboarding:" value={onboarding} onChange={(value) => { setPage(1); setOnboarding(value); }} options={[{ value: 'ALL', label: 'All' }, { value: 'CLIENT_CREATED', label: 'Client created' }, { value: 'IN_PROGRESS', label: 'In progress' }, { value: 'COMPLETED', label: 'Completed' }]} />
          <WaSelect label="Health:" value={health} onChange={(value) => { setPage(1); setHealth(value); }} options={[{ value: 'ALL', label: 'All' }, { value: 'HEALTHY', label: 'Healthy' }, { value: 'ATTENTION', label: 'Warning' }, { value: 'CRITICAL', label: 'Critical' }, { value: 'UNKNOWN', label: 'Unknown' }]} />
          <WaSelect label="Sort:" value={sort} onChange={(value) => { setPage(1); setSort(value); }} options={[{ value: 'created', label: 'Onboarded date' }, { value: 'name', label: 'Name' }]} />
        </div>
        {error && <p className="mb-3 text-sm text-rose-700">{error}</p>}
        {syncNote && <p className="mb-3 text-sm text-slate-600">{syncNote}</p>}
        <ProviderTable
          columns={['Client', 'Contact', 'WABAs', 'Phone numbers', 'Health', 'Connection', 'Last sync', 'Actions']}
          empty="No onboarded clients yet. Share a Meta onboarding link to add one."
          rows={visible.map((row) => (
            <tr key={row.id} className="hover:bg-[#faf9fd]">
              <Td>
                <div className="flex items-center gap-3">
                  <WaAvatar name={row.name} />
                  <div>
                    <ProviderLink href={`/admin/wa-provider/clients/${row.id}`}>{row.name}</ProviderLink>
                    <p className="text-xs text-slate-400">{row.business_category || 'Workspace'}</p>
                  </div>
                </div>
              </Td>
              <Td>
                <p className="flex items-center gap-1.5 text-sm text-slate-700">
                  <Icon name="UserIcon" size={14} className="text-slate-400" />
                  {row.contact_name || row.email || '—'}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
                  <Icon name="PhoneIcon" size={12} />
                  {row.phone || row.email || '—'}
                </p>
              </Td>
              <Td>{row.waba_count || 0}</Td>
              <Td>{row.phone_count}</Td>
              <Td>
                <StatusPill value={row.platform_health === 'HEALTHY' ? 'Healthy' : row.platform_health === 'ATTENTION' ? 'Warning' : row.platform_health} />
              </Td>
              <Td>
                <StatusPill value={row.meta_connection_status || 'Disconnected'} />
              </Td>
              <Td>{when(row.last_synced_at)}</Td>
              <Td>
                <div className="flex items-center gap-2">
                  <ProviderLink href={`/admin/wa-provider/clients/${row.id}`}>Open</ProviderLink>
                  <ProviderLink href={`/admin/wa-provider/clients/${row.id}/settings`}>Edit</ProviderLink>
                  <div className="relative">
                    <button type="button" className="rounded-lg p-1.5 text-slate-400 hover:bg-[#f4f1ff] hover:text-[#6d4aff]" aria-label={`More actions for ${row.name}`} onClick={() => setMenu(menu === row.id ? '' : row.id)}>
                      <Icon name="EllipsisVerticalIcon" size={16} />
                    </button>
                    {menu === row.id ? (
                      <div className="absolute right-0 z-20 mt-1 w-48 rounded-xl border border-[#ece9f6] bg-white p-1 text-sm shadow-lg">
                        <button type="button" className="block w-full rounded-lg px-3 py-2 text-left hover:bg-[#f7f5ff]" onClick={async () => { setMenu(''); await fetch(`/api/admin/wa-provider/clients/${row.id}/sync`, { method: 'POST' }); load(); }}>Retry sync</button>
                        <a className="block rounded-lg px-3 py-2 hover:bg-[#f7f5ff]" href={`/admin/wa-provider/clients/${row.id}/settings`}>Integration details</a>
                        <button type="button" className="block w-full rounded-lg px-3 py-2 text-left text-rose-700 hover:bg-rose-50" onClick={async () => {
                          setMenu('');
                          if (!window.confirm(`Archive ${row.name}? Messages and templates stay stored, and the workspace is hidden.`)) return;
                          await fetch(`/api/admin/wa-provider/clients/${row.id}/status`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'ARCHIVED' }) });
                          load();
                        }}>Archive client</button>
                      </div>
                    ) : null}
                  </div>
                </div>
              </Td>
            </tr>
          ))}
        />
        <div className="mt-4 flex items-center justify-between text-sm text-slate-500">
          <span>{filtered.length} clients</span>
          <div className="flex items-center gap-2">
            <button type="button" className="rounded-lg border border-[#e7e4f2] px-3 py-1 disabled:opacity-40" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</button>
            <span>Page {Math.min(page, pageCount)} of {pageCount}</span>
            <button type="button" className="rounded-lg border border-[#e7e4f2] px-3 py-1 disabled:opacity-40" disabled={page >= pageCount} onClick={() => setPage((current) => current + 1)}>Next</button>
          </div>
        </div>
      </WaPanel>
    </ProviderShell>
  );
}

function LinkCard({
  title,
  description,
  url,
  copied,
  featured,
  onCopy,
}: {
  title: string;
  description: string;
  url?: string;
  copied: boolean;
  featured?: boolean;
  onCopy: () => void;
}) {
  return (
    <div className={`rounded-2xl border p-4 ${featured ? 'border-[#ddd6ff] bg-[#f7f5ff]' : 'border-[#ece9f6] bg-[#fbfbfe]'}`}>
      <div className="flex items-start gap-3">
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${featured ? 'bg-white text-[#6d4aff]' : 'bg-white text-sky-600'}`}>
          <Icon name={featured ? 'CodeBracketIcon' : 'LinkIcon'} size={18} />
        </span>
        <div>
          <p className="text-sm font-semibold text-slate-900">{title}</p>
          <p className="mt-0.5 text-xs text-slate-500">{description}</p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate rounded-xl border border-[#e7e4f2] bg-white px-3 py-2 font-mono text-[11px] text-slate-500">{url || 'Loading…'}</p>
        <button type="button" onClick={onCopy} className="rounded-xl border border-[#e7e4f2] bg-white p-2 text-slate-500 hover:text-[#6d4aff]" aria-label="Copy link">
          <Icon name="ClipboardDocumentIcon" size={16} />
        </button>
        <button type="button" onClick={onCopy} className="rounded-xl bg-[#6d4aff] px-3 py-2 text-xs font-semibold text-white">
          {copied ? 'Copied' : 'Copy Link'}
        </button>
      </div>
    </div>
  );
}
