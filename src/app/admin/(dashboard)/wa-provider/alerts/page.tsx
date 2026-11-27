'use client';

import { useEffect, useState } from 'react';
import { useClientWorkspace, WorkspaceRedirect } from '@/components/admin/wa-provider/client-workspace-context';
import { ProviderLink, ProviderShell, ProviderTable, StatusPill, Td, WaButton, WaPage, WaPanel, WaStats, when } from '@/components/admin/wa-provider/ProviderUi';

export default function AlertsPage() {
  const clientId = useClientWorkspace()?.clientId || '';
  const [rows, setRows] = useState<any[]>([]);
  const load = () => fetch(`/api/admin/wa-provider/alerts?clientId=${encodeURIComponent(clientId)}`).then((r) => r.json()).then((b) => setRows(b.rows || []));
  useEffect(() => { if (clientId) load(); }, [clientId]);
  if (!clientId) return <WorkspaceRedirect />;
  const act = async (id: string, action: string) => {
    await fetch(`/api/admin/wa-provider/alerts/${id}/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ note: 'Reviewed', clientId }) });
    load();
  };
  return (
    <ProviderShell>
      <WaPage title="Alerts" description="Quality, webhook, template and onboarding issues for this client." icon="BellAlertIcon" />
      <WaStats
        items={[
          { label: 'Alerts', value: rows.length, icon: 'BellAlertIcon', tone: 'violet' },
          { label: 'Open', value: rows.filter((row) => String(row.status).toUpperCase() === 'OPEN').length, icon: 'ExclamationCircleIcon', tone: 'rose' },
          { label: 'Acknowledged', value: rows.filter((row) => String(row.status).toUpperCase() === 'ACKNOWLEDGED').length, icon: 'ClockIcon', tone: 'amber' },
          { label: 'Resolved', value: rows.filter((row) => String(row.status).toUpperCase() === 'RESOLVED').length, icon: 'CheckCircleIcon', tone: 'green' },
        ]}
      />
      <WaPanel title="Alert centre" description="Acknowledge or resolve issues without leaving the provider console." icon="BellAlertIcon">
        <ProviderTable
          columns={['Title', 'Type', 'Severity', 'Status', 'Created', 'Actions']}
          rows={rows.map((row) => (
            <tr key={row.id}>
              <Td>
                {row.client_id ? <ProviderLink href={`/admin/wa-provider/clients/${row.client_id}`}>{row.title}</ProviderLink> : row.title}
                <p className="text-[11px] text-slate-500">{row.description}</p>
              </Td>
              <Td>{row.type}</Td>
              <Td><StatusPill value={row.severity} /></Td>
              <Td><StatusPill value={row.status} /></Td>
              <Td>{when(row.created_at)}</Td>
              <Td>
                <div className="flex gap-2 text-xs">
                  <WaButton variant="ghost" onClick={() => act(row.id, 'acknowledge')}>Acknowledge</WaButton>
                  <WaButton variant="ghost" onClick={() => act(row.id, 'resolve')}>Resolve</WaButton>
                </div>
              </Td>
            </tr>
          ))}
        />
      </WaPanel>
    </ProviderShell>
  );
}
