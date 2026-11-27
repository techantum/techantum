'use client';

import ResourcePage, { cellStatus, cellWhen } from '@/components/admin/wa-provider/ResourcePage';
import { StatusPill } from '@/components/admin/wa-provider/ProviderUi';

export default function WabasPage() {
  return (
    <ResourcePage
      title="WhatsApp Accounts"
      description="WhatsApp Business accounts linked to this client."
      icon="IdentificationIcon"
      endpoint="/api/admin/wa-provider/wabas"
      searchHint="Search by WABA name or ID..."
      columns={['WABA name', 'WABA ID', 'Status', 'Subscription', 'Webhooks', 'Last sync']}
      filters={[{ key: 'account_status', label: 'Status:', options: [{ value: 'APPROVED', label: 'Approved' }, { value: 'PENDING', label: 'Pending' }, { value: 'REJECTED', label: 'Rejected' }] }]}
      stats={(rows) => {
        const approved = rows.filter((row) => String(row.account_status || '').toUpperCase() === 'APPROVED').length;
        const subscribed = rows.filter((row) => row.webhook_subscribed).length;
        return [
          { label: 'Total Accounts', value: rows.length, icon: 'Square3Stack3DIcon', tone: 'violet' as const },
          { label: 'Approved', value: approved, icon: 'CheckCircleIcon', tone: 'green' as const },
          { label: 'Subscribed', value: subscribed, icon: 'ArrowPathIcon', tone: 'amber' as const },
          { label: 'Webhooks', value: subscribed, hint: subscribed ? `${subscribed} Active` : undefined, icon: 'ShareIcon', tone: 'green' as const },
        ];
      }}
      render={(row) => [
        String(row.name || '—'),
        String(row.waba_id || ''),
        cellStatus(row.account_status),
        row.webhook_subscribed ? <StatusPill value="Subscribed" /> : <StatusPill value="Pending" />,
        row.webhook_subscribed ? <StatusPill value="Active" /> : <StatusPill value="Disconnected" />,
        cellWhen(row.last_synced_at),
      ]}
    />
  );
}
