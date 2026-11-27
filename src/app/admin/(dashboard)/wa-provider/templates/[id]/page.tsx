'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { clientHref, useClientWorkspace, WorkspaceRedirect } from '@/components/admin/wa-provider/client-workspace-context';
import { ProviderShell, StatusPill, WaButton, WaPage, WaPanel } from '@/components/admin/wa-provider/ProviderUi';

export default function TemplateDetailPage() {
  const workspace = useClientWorkspace();
  const params = useParams<{ id: string; templateId?: string }>();
  const templateId = params.templateId || '';
  const [row, setRow] = useState<any>(null);
  useEffect(() => {
    if (!workspace?.clientId || !templateId) return;
    fetch(`/api/admin/wa-provider/templates?clientId=${encodeURIComponent(workspace.clientId)}&q=${templateId}`)
      .then((r) => r.json())
      .then((body) => setRow((body.rows || []).find((item: any) => item.id === templateId) || null));
  }, [workspace?.clientId, templateId]);
  if (!workspace?.clientId) return <WorkspaceRedirect />;
  if (!row) return <ProviderShell><WaPage title="Template" icon="DocumentDuplicateIcon" crumb="Templates" /></ProviderShell>;
  return (
    <ProviderShell>
      <WaPage title={row.name} description="Internal status is Tech Provider review. Meta status comes only from Meta." icon="DocumentDuplicateIcon" crumb="Templates" action={<WaButton variant="ghost" href={clientHref(workspace.clientId, 'templates')}>Back to templates</WaButton>} />
      <WaPanel title="Statuses" icon="DocumentDuplicateIcon">
        <div className="flex gap-3">
          <StatusPill value={row.internal_status} />
          <StatusPill value={row.meta_status} />
        </div>
        <p className="text-sm text-slate-600 mt-3">{row.body}</p>
        {row.rejection_reason && <p className="text-sm text-rose-700 mt-2">{row.rejection_reason}</p>}
      </WaPanel>
    </ProviderShell>
  );
}
