'use client';

import { useEffect, useState } from 'react';
import { useClientWorkspace, WorkspaceRedirect } from '@/components/admin/wa-provider/client-workspace-context';
import { ProviderShell, ProviderTable, StatusPill, Td, WaButton, WaPage, WaPanel, WaStats, when } from '@/components/admin/wa-provider/ProviderUi';

export default function WebhooksPage() {
  const clientId = useClientWorkspace()?.clientId || '';
  const [rows, setRows] = useState<any[]>([]);
  const [payload, setPayload] = useState<any>(null);
  const load = () => fetch(`/api/admin/wa-provider/webhooks?clientId=${encodeURIComponent(clientId)}`).then((r) => r.json()).then((b) => setRows(b.rows || []));
  useEffect(() => { if (clientId) load(); }, [clientId]);
  if (!clientId) return <WorkspaceRedirect />;
  return (
    <ProviderShell>
      <WaPage title="Webhooks" description="Meta events matched to this client by WhatsApp account or phone number." icon="ShareIcon" />
      <WaStats
        items={[
          { label: 'Events', value: rows.length, icon: 'ShareIcon', tone: 'violet' },
          { label: 'Processed', value: rows.filter((row) => String(row.processing_status).toUpperCase() === 'PROCESSED').length, icon: 'CheckCircleIcon', tone: 'green' },
          { label: 'Pending', value: rows.filter((row) => ['RECEIVED', 'PROCESSING'].includes(String(row.processing_status).toUpperCase())).length, icon: 'ClockIcon', tone: 'amber' },
          { label: 'Failed', value: rows.filter((row) => String(row.processing_status).toUpperCase() === 'FAILED').length, icon: 'ExclamationCircleIcon', tone: 'rose' },
        ]}
      />
      <WaPanel title="Webhook events" description="Inspect the payload or reprocess an event." icon="ShareIcon">
        <ProviderTable
          columns={['Received', 'WABA', 'Event', 'Status', 'Attempts', 'Error', 'Actions']}
          rows={rows.map((row) => (
            <tr key={row.id}>
              <Td>{when(row.received_at)}</Td>
              <Td className="font-mono text-xs">{row.waba_id || '—'}</Td>
              <Td>{row.event_type}</Td>
              <Td><StatusPill value={row.processing_status} /></Td>
              <Td>{row.attempts}</Td>
              <Td className="text-xs text-rose-700">{row.error_message || '—'}</Td>
              <Td>
                <div className="flex gap-2">
                  <WaButton variant="ghost" onClick={async () => {
                    const res = await fetch(`/api/admin/wa-provider/webhooks/${row.id}/payload`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId }) });
                    setPayload(await res.json());
                  }}>Payload</WaButton>
                  <WaButton variant="ghost" onClick={async () => { await fetch(`/api/admin/wa-provider/webhooks/${row.id}/reprocess`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId }) }); load(); }}>Reprocess</WaButton>
                </div>
              </Td>
            </tr>
          ))}
        />
      </WaPanel>
      {payload && (
        <WaPanel title="Payload viewer" icon="CodeBracketIcon">
          <pre className="max-h-80 overflow-auto rounded-xl bg-slate-950 p-3 text-xs text-slate-100">{JSON.stringify(payload, null, 2)}</pre>
        </WaPanel>
      )}
    </ProviderShell>
  );
}
