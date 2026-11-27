'use client';

import ResourcePage, { cellWhen } from '@/components/admin/wa-provider/ResourcePage';
import { StatusPill } from '@/components/admin/wa-provider/ProviderUi';

export default function ContactsPage() {
  return (
    <ResourcePage
      title="Contacts"
      description="Contacts created from this client’s WhatsApp conversations."
      icon="UsersIcon"
      endpoint="/api/admin/wa-provider/contacts"
      searchHint="Search by name, phone, or email"
      columns={['Name', 'Phone', 'Email', 'Opt-in', 'Last interaction']}
      stats={(rows) => [
        { label: 'Contacts', value: rows.length, icon: 'UsersIcon', tone: 'violet' as const },
        { label: 'Opted in', value: rows.filter((row) => String(row.opt_in_status).toUpperCase() === 'OPTED_IN').length, icon: 'CheckCircleIcon', tone: 'green' as const },
        { label: 'With email', value: rows.filter((row) => row.email).length, icon: 'EnvelopeIcon', tone: 'sky' as const },
        { label: 'Recent', value: rows.filter((row) => row.last_interaction_at).length, icon: 'ClockIcon', tone: 'amber' as const },
      ]}
      render={(row) => [String(row.name || '—'), String(row.phone || ''), String(row.email || '—'), <StatusPill key="opt" value={String(row.opt_in_status || 'UNKNOWN')} />, cellWhen(row.last_interaction_at)]}
    />
  );
}
