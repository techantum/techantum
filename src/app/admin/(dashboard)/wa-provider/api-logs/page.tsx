'use client';

import ResourcePage, { cellStatus, cellWhen } from '@/components/admin/wa-provider/ResourcePage';

export default function ApiLogsPage() {
  return (
    <ResourcePage
      title="API Logs"
      description="Meta Graph API requests made for this client. Tokens and secrets are never stored."
      icon="CommandLineIcon"
      endpoint="/api/admin/wa-provider/api-logs"
      searchHint="Search operations or endpoints"
      columns={['When', 'Operation', 'Endpoint', 'HTTP', 'Status', 'Duration', 'Retries']}
      filters={[{ key: 'status', label: 'Status:', options: [{ value: 'SUCCESS', label: 'Success' }, { value: 'FAILED', label: 'Failed' }] }]}
      stats={(rows) => [
        { label: 'Requests', value: rows.length, icon: 'CommandLineIcon', tone: 'violet' as const },
        { label: 'Success', value: rows.filter((row) => String(row.status).toUpperCase() === 'SUCCESS').length, icon: 'CheckCircleIcon', tone: 'green' as const },
        { label: 'Failed', value: rows.filter((row) => String(row.status).toUpperCase() === 'FAILED').length, icon: 'ExclamationCircleIcon', tone: 'rose' as const },
        { label: 'Retries', value: rows.reduce((sum, row) => sum + Number(row.retry_count || 0), 0), icon: 'ArrowPathIcon', tone: 'amber' as const },
      ]}
      render={(row) => [cellWhen(row.created_at), String(row.operation || ''), String(row.endpoint || ''), String(row.http_status || ''), cellStatus(row.status), `${row.duration_ms || 0} ms`, String(row.retry_count ?? 0)]}
    />
  );
}
