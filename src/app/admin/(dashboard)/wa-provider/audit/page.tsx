'use client';

import ResourcePage, { cellWhen } from '@/components/admin/wa-provider/ResourcePage';

export default function AuditPage() {
  return (
    <ResourcePage
      title="Audit Logs"
      description="Actions recorded for this client. These rows cannot be edited or deleted."
      icon="ClipboardDocumentCheckIcon"
      endpoint="/api/admin/wa-provider/audit"
      searchHint="Search actions"
      columns={['When', 'Action', 'Resource', 'Resource ID']}
      stats={(rows) => [
        { label: 'Events', value: rows.length, icon: 'ClipboardDocumentCheckIcon', tone: 'violet' as const },
        { label: 'Client actions', value: rows.filter((row) => String(row.action || '').startsWith('client.')).length, icon: 'UserGroupIcon', tone: 'green' as const },
        { label: 'Templates', value: rows.filter((row) => String(row.resource_type || '').includes('template')).length, icon: 'DocumentDuplicateIcon', tone: 'sky' as const },
        { label: 'Latest', value: rows[0] ? String(rows[0].action || '—') : '—', icon: 'ClockIcon', tone: 'amber' as const },
      ]}
      render={(row) => [cellWhen(row.created_at), String(row.action || ''), String(row.resource_type || ''), String(row.resource_id || '—')]}
    />
  );
}
