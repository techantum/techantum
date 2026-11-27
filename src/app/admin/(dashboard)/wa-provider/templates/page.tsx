'use client';

import { useEffect, useState } from 'react';
import { clientHref, useClientWorkspace, WorkspaceRedirect } from '@/components/admin/wa-provider/client-workspace-context';
import { ProviderLink, ProviderShell, ProviderTable, StatusPill, Td, WaButton, WaPage, WaPanel, WaSearch, WaStats, when } from '@/components/admin/wa-provider/ProviderUi';

const TABS = [
  { id: 'ALL', label: 'All' },
  { id: 'DRAFT', label: 'Draft' },
  { id: 'INTERNAL_REVIEW', label: 'Internal Review' },
  { id: 'READY', label: 'Ready for Meta' },
  { id: 'PENDING', label: 'Pending Meta' },
  { id: 'APPROVED', label: 'Approved' },
  { id: 'REJECTED', label: 'Rejected' },
  { id: 'FLAGGED', label: 'Flagged' },
  { id: 'DISABLED', label: 'Disabled' },
];

export default function TemplatesPage() {
  const workspace = useClientWorkspace();
  const clientId = workspace?.clientId || '';
  const [tab, setTab] = useState('ALL');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<any[]>([]);

  const load = () => {
    if (!clientId) return;
    fetch(`/api/admin/wa-provider/templates?clientId=${encodeURIComponent(clientId)}&tab=${tab}&q=${encodeURIComponent(q)}`)
      .then((r) => r.json())
      .then((body) => setRows(body.rows || []));
  };
  useEffect(load, [tab, q, clientId]);
  if (!clientId) return <WorkspaceRedirect />;

  const review = async (id: string, decision: string) => {
    await fetch(`/api/admin/wa-provider/templates/${id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision, comments: 'Internal Tech Provider review', clientId }),
    });
    load();
  };
  const submit = async (id: string) => {
    await fetch(`/api/admin/wa-provider/templates/${id}/submit`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId }) });
    load();
  };

  return (
    <ProviderShell>
      <WaPage
        title="Templates"
        description="Internal approval is Tech Provider approval only. Meta approval is a separate status."
        icon="DocumentDuplicateIcon"
        action={
          <>
            <WaButton variant="ghost" href={clientHref(clientId, 'templates/library')}>
              Library
            </WaButton>
            <WaButton href={clientHref(clientId, 'templates/new')}>+ Create template</WaButton>
          </>
        }
      />
      <WaStats
        items={[
          { label: 'Templates', value: rows.length, icon: 'DocumentDuplicateIcon', tone: 'violet' },
          { label: 'Approved', value: rows.filter((row) => String(row.meta_status).toUpperCase().includes('APPROVED')).length, icon: 'CheckCircleIcon', tone: 'green' },
          { label: 'Pending', value: rows.filter((row) => String(row.meta_status).toUpperCase().includes('PENDING')).length, icon: 'ClockIcon', tone: 'amber' },
          { label: 'Rejected', value: rows.filter((row) => String(row.meta_status).toUpperCase().includes('REJECTED')).length, icon: 'ExclamationCircleIcon', tone: 'rose' },
        ]}
      />
      <div className="flex gap-2 overflow-x-auto">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ${tab === item.id ? 'bg-[#6d4aff] text-white' : 'border border-[#e7e4f2] bg-white text-slate-600'}`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <WaPanel title="Message templates" description="Review internally, then submit approved templates to Meta." icon="DocumentDuplicateIcon">
        <div className="mb-4">
          <WaSearch value={q} onChange={setQ} placeholder="Template name or body" />
        </div>
        <ProviderTable
          columns={['Name', 'Client', 'Category', 'Language', 'Internal', 'Meta', 'Updated', 'Actions']}
          rows={rows.map((row) => (
            <tr key={row.id} className="hover:bg-slate-50">
              <Td>
                <ProviderLink href={clientHref(clientId, `templates/${row.id}`)}>{row.name}</ProviderLink>
              </Td>
              <Td>{row.wa_clients?.name || '—'}</Td>
              <Td>{row.category}</Td>
              <Td>{row.language}</Td>
              <Td>
                <StatusPill value={row.internal_status} />
              </Td>
              <Td>
                <StatusPill value={row.meta_status} />
              </Td>
              <Td>{when(row.updated_at)}</Td>
              <Td>
                <div className="flex flex-wrap gap-2 text-xs">
                  <button type="button" className="text-indigo-700 hover:underline" onClick={() => review(row.id, 'INTERNAL_REVIEW')}>
                    Internal review
                  </button>
                  <button type="button" className="text-indigo-700 hover:underline" onClick={() => review(row.id, 'INTERNAL_APPROVED')}>
                    Approve internally
                  </button>
                  <button type="button" className="text-indigo-700 hover:underline" onClick={() => submit(row.id)}>
                    Submit to Meta
                  </button>
                </div>
              </Td>
            </tr>
          ))}
        />
      </WaPanel>
    </ProviderShell>
  );
}
