'use client';

import { useEffect, useState } from 'react';
import { useClientWorkspace, WorkspaceRedirect } from '@/components/admin/wa-provider/client-workspace-context';
import { ProviderShell, ProviderTable, Td, WaButton, WaPage, WaPanel, WaSelect, WaStats } from '@/components/admin/wa-provider/ProviderUi';

export default function AnalyticsPage() {
  const workspace = useClientWorkspace();
  const clientId = workspace?.clientId || '';
  const [range, setRange] = useState('this_month');
  const [groupBy, setGroupBy] = useState('type');
  const [data, setData] = useState<any>(null);
  useEffect(() => {
    if (!clientId) return;
    fetch(`/api/admin/wa-provider/analytics?clientId=${encodeURIComponent(clientId)}&range=${range}&groupBy=${groupBy}`).then((r) => r.json()).then(setData);
  }, [range, groupBy, clientId]);
  if (!clientId) return <WorkspaceRedirect />;
  const exportRows = async () => {
    const res = await fetch('/api/admin/wa-provider/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'wa_messages', clientId }) });
    const body = await res.json();
    const csv = ['id,status,type,created_at', ...(body.rows || []).map((r: any) => [r.id, r.status, r.type, r.created_at].join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'wa-messages.csv';
    a.click();
  };
  return (
    <ProviderShell>
      <WaPage
        title="Analytics"
        description="Messaging performance for this client."
        icon="ChartBarIcon"
        action={<WaButton variant="ghost" onClick={exportRows}>Export CSV</WaButton>}
      />
      <div className="flex flex-wrap gap-3">
        <WaSelect
          label="Range:"
          value={range}
          onChange={setRange}
          options={[
            { value: 'today', label: 'Today' },
            { value: 'last_7', label: 'Last 7 days' },
            { value: 'this_month', label: 'This month' },
            { value: 'previous_month', label: 'Previous month' },
          ]}
        />
        <WaSelect
          label="Group by:"
          value={groupBy}
          onChange={setGroupBy}
          options={[
            { value: 'client_id', label: 'Client' },
            { value: 'waba_id', label: 'WABA' },
            { value: 'template_id', label: 'Template' },
            { value: 'campaign_id', label: 'Campaign' },
            { value: 'type', label: 'Message type' },
          ]}
        />
      </div>
      <WaStats
        items={[
          { label: 'Sent', value: data?.overview?.sent ?? 0, icon: 'PaperAirplaneIcon', tone: 'violet' },
          { label: 'Delivery %', value: `${data?.overview?.deliveryRate ?? 0}%`, icon: 'CheckCircleIcon', tone: 'green' },
          { label: 'Read %', value: `${data?.overview?.readRate ?? 0}%`, icon: 'EyeIcon', tone: 'sky' },
          { label: 'Failure %', value: `${data?.overview?.failureRate ?? 0}%`, icon: 'ExclamationCircleIcon', tone: 'rose' },
        ]}
      />
      <WaPanel title="Breakdown" icon="ChartBarIcon">
        <ProviderTable
          columns={['Key', 'Sent', 'Delivered', 'Read', 'Failed']}
          rows={(data?.breakdown || []).map((row: any) => (
            <tr key={row.key}>
              <Td>{row.key}</Td>
              <Td>{row.sent}</Td>
              <Td>{row.delivered}</Td>
              <Td>{row.read}</Td>
              <Td>{row.failed}</Td>
            </tr>
          ))}
        />
      </WaPanel>
    </ProviderShell>
  );
}
