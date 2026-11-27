'use client';

import ResourcePage, { cellStatus, cellWhen } from '@/components/admin/wa-provider/ResourcePage';

function related(value: unknown, field: string) {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== 'object') return '';
  return String((row as Record<string, unknown>)[field] || '');
}

export default function MessagesPage() {
  return (
    <ResourcePage
      title="Messages"
      description="Sent, delivered, read, and failed messages for this client."
      icon="ChatBubbleBottomCenterTextIcon"
      endpoint="/api/admin/wa-provider/messages"
      searchHint="Search by message ID or status"
      columns={['Contact', 'Number', 'Template', 'Direction', 'Type', 'Status', 'Created']}
      filters={[{ key: 'status', label: 'Status:', options: [{ value: 'SENT', label: 'Sent' }, { value: 'DELIVERED', label: 'Delivered' }, { value: 'READ', label: 'Read' }, { value: 'FAILED', label: 'Failed' }] }]}
      stats={(rows) => [
        { label: 'Messages', value: rows.length, icon: 'ChatBubbleBottomCenterTextIcon', tone: 'violet' as const },
        { label: 'Delivered', value: rows.filter((row) => ['DELIVERED', 'READ'].includes(String(row.status))).length, icon: 'CheckCircleIcon', tone: 'green' as const },
        { label: 'Read', value: rows.filter((row) => row.status === 'READ').length, icon: 'EyeIcon', tone: 'sky' as const },
        { label: 'Failed', value: rows.filter((row) => row.status === 'FAILED').length, icon: 'ExclamationCircleIcon', tone: 'rose' as const },
      ]}
      render={(row) => [
        related(row.wa_contacts, 'name') || related(row.wa_contacts, 'phone') || '—',
        related(row.wa_phone_numbers, 'display_phone_number') || '—',
        related(row.wa_templates, 'name') || String(row.type || '—'),
        String(row.direction || ''),
        String(row.type || ''),
        cellStatus(row.status),
        cellWhen(row.created_at),
      ]}
    />
  );
}
