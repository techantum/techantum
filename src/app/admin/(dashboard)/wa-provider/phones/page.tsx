'use client';

import ResourcePage, { cellStatus, cellWhen } from '@/components/admin/wa-provider/ResourcePage';
import { formatMessagingLimit } from '@/components/whatsapp/portal-ui';
import { resolveMetaPhoneState } from '@/lib/whatsapp-provider/phone-status';

export default function PhonesPage() {
  return (
    <ResourcePage
      title="Phone Numbers"
      description="Phone numbers linked to this client’s WhatsApp Business accounts."
      icon="PhoneIcon"
      endpoint="/api/admin/wa-provider/phones"
      searchHint="Search by phone, verified name, or phone number ID"
      columns={['Phone', 'Phone Number ID', 'Verified name', 'Quality', 'Meta status', 'Messaging', 'Last sync']}
      filters={[{ key: 'quality_rating', label: 'Quality:', options: [{ value: 'GREEN', label: 'Green' }, { value: 'YELLOW', label: 'Yellow' }, { value: 'RED', label: 'Red' }] }]}
      stats={(rows) => [
        { label: 'Total numbers', value: rows.length, icon: 'PhoneIcon', tone: 'violet' as const },
        { label: 'Green quality', value: rows.filter((row) => String(row.quality_rating).toUpperCase() === 'GREEN').length, icon: 'CheckCircleIcon', tone: 'green' as const },
        { label: 'Needs attention', value: rows.filter((row) => ['YELLOW', 'RED'].includes(String(row.quality_rating).toUpperCase())).length, icon: 'ExclamationCircleIcon', tone: 'amber' as const },
        { label: 'Connected', value: rows.filter((row) => resolveMetaPhoneState(row).label === 'CONNECTED').length, icon: 'SignalIcon', tone: 'sky' as const },
      ]}
      render={(row) => {
        const state = resolveMetaPhoneState(row);
        return [String(row.display_phone_number || '—'), String(row.phone_number_id || ''), String(row.verified_name || '—'), cellStatus(row.quality_rating), cellStatus(state.label), formatMessagingLimit(String(row.messaging_status || '')), cellWhen(row.last_synced_at)];
      }}
    />
  );
}
