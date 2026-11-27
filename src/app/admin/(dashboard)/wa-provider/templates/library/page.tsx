'use client';

import { useEffect, useState } from 'react';
import AdminButton from '@/components/admin/AdminButton';
import { clientHref, useClientWorkspace, WorkspaceRedirect } from '@/components/admin/wa-provider/client-workspace-context';
import { ProviderShell, WaButton, WaPage, WaPanel } from '@/components/admin/wa-provider/ProviderUi';

export default function TemplateLibraryPage() {
  const workspace = useClientWorkspace();
  const clientId = workspace?.clientId || '';
  const [rows, setRows] = useState<any[]>([]);
  const [note, setNote] = useState('');
  useEffect(() => {
    fetch('/api/admin/wa-provider/templates/library').then((r) => r.json()).then((b) => setRows(b.rows || []));
  }, []);
  if (!clientId) return <WorkspaceRedirect />;
  return (
    <ProviderShell>
      <WaPage title="Template library" description="Master templates. Use Template creates a client-owned copy. Nothing is submitted to Meta automatically." icon="RectangleStackIcon" crumb="Templates" action={<WaButton variant="ghost" href={clientHref(clientId, 'templates')}>Back to templates</WaButton>} />
      <WaPanel title="Master templates" icon="RectangleStackIcon">
        <p className="text-sm text-slate-500">Copies are created for {workspace?.data?.client.name || 'this client'} and are not submitted to Meta.</p>
        {note ? <p className="mt-2 text-sm text-emerald-700">{note}</p> : null}
        <div className="grid md:grid-cols-2 gap-3 mt-3">
          {rows.map((row) => (
            <div key={row.id} className="rounded-2xl border border-[#ece9f6] bg-[#fbfbfe] p-4">
              <p className="text-xs uppercase text-slate-500">{row.category}</p>
              <p className="font-semibold">{row.name}</p>
              <p className="text-sm text-slate-600 mt-1">{row.body}</p>
              <AdminButton
                size="sm"
                className="mt-2"
                onClick={async () => {
                  const res = await fetch('/api/admin/wa-provider/templates/library/use', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ libraryId: row.id, clientId }) });
                  setNote(res.ok ? 'Template copied into this client workspace.' : 'Could not copy this template.');
                }}
              >
                Use Template
              </AdminButton>
            </div>
          ))}
        </div>
      </WaPanel>
    </ProviderShell>
  );
}
