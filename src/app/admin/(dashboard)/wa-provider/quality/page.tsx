'use client';

import { useEffect, useState } from 'react';
import { useClientWorkspace, WorkspaceRedirect } from '@/components/admin/wa-provider/client-workspace-context';
import { ProviderShell, ProviderTable, StatusPill, Td, WaPage, WaPanel, WaStats, when } from '@/components/admin/wa-provider/ProviderUi';
import { resolveMetaPhoneState } from '@/lib/whatsapp-provider/phone-status';

export default function QualityPage() {
  const clientId = useClientWorkspace()?.clientId || '';
  const [phones, setPhones] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  useEffect(() => {
    if (!clientId) return;
    fetch(`/api/admin/wa-provider/quality?clientId=${encodeURIComponent(clientId)}`).then((r) => r.json()).then((b) => {
      setPhones(b.phones || []);
      setHistory(b.history || []);
    });
  }, [clientId]);
  if (!clientId) return <WorkspaceRedirect />;
  const groups = ['GREEN', 'YELLOW', 'RED', 'UNKNOWN'];
  return (
    <ProviderShell>
      <WaPage title="Quality & Health" description="Quality and connection state for this client’s phone numbers." icon="HeartIcon" />
      <WaStats
        items={[
          { label: 'Numbers', value: phones.length, icon: 'PhoneIcon', tone: 'violet' },
          { label: 'Green', value: phones.filter((p) => (p.quality_rating || '').toUpperCase() === 'GREEN').length, icon: 'CheckCircleIcon', tone: 'green' },
          { label: 'Yellow', value: phones.filter((p) => (p.quality_rating || '').toUpperCase() === 'YELLOW').length, icon: 'ExclamationCircleIcon', tone: 'amber' },
          { label: 'Red', value: phones.filter((p) => (p.quality_rating || '').toUpperCase() === 'RED').length, icon: 'ExclamationCircleIcon', tone: 'rose' },
        ]}
      />
      {groups.map((group) => (
        <WaPanel key={group} title={group} icon="HeartIcon">
          <ProviderTable
            columns={['Client', 'Phone', 'Quality', 'Meta status']}
            rows={phones.filter((p) => (p.quality_rating || 'UNKNOWN').toUpperCase() === group || (group === 'UNKNOWN' && !['GREEN', 'YELLOW', 'RED'].includes((p.quality_rating || '').toUpperCase()))).map((row) => (
              <tr key={row.id}>
                <Td>{row.wa_clients?.name || '—'}</Td>
                <Td>{row.display_phone_number}</Td>
                <Td><StatusPill value={row.quality_rating} /></Td>
                <Td><StatusPill value={resolveMetaPhoneState(row).label} /></Td>
              </tr>
            ))}
          />
        </WaPanel>
      ))}
      <WaPanel title="Quality history" icon="ClockIcon">
        <ProviderTable
          columns={['Phone', 'Change', 'When']}
          rows={history.map((row) => (
            <tr key={row.id}>
              <Td>{row.wa_phone_numbers?.display_phone_number || row.phone_number_id}</Td>
              <Td>{row.previous_quality} → {row.new_quality}</Td>
              <Td>{when(row.occurred_at)}</Td>
            </tr>
          ))}
        />
      </WaPanel>
    </ProviderShell>
  );
}
