'use client';

import { useEffect, useState } from 'react';
import { OpsOverviewField } from '@/components/admin/ops/OpsUi';
import { useClientWorkspace, WorkspaceRedirect } from '@/components/admin/wa-provider/client-workspace-context';
import { ProviderShell, StatusPill, WaButton, WaPage, WaPanel, WaStats, when } from '@/components/admin/wa-provider/ProviderUi';

export default function SettingsPage() {
  const workspace = useClientWorkspace();
  const clientId = workspace?.clientId || '';
  const [settings, setSettings] = useState<any>(null);
  const [health, setHealth] = useState<any>(null);
  const load = () => fetch(`/api/admin/wa-provider/settings?clientId=${encodeURIComponent(clientId)}`).then((r) => r.json()).then(setSettings);
  useEffect(() => { if (clientId) load(); }, [clientId]);
  if (!clientId) return <WorkspaceRedirect />;
  return (
    <ProviderShell>
      <WaPage
        title="Settings"
        description="Connection health for this client. Tokens are never shown."
        icon="Cog6ToothIcon"
        action={
          <WaButton
            onClick={async () => {
              const wabaId = workspace?.data?.wabas?.[0]?.waba_id;
              const res = await fetch('/api/admin/wa-provider/health', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ wabaId }) });
              setHealth(await res.json());
            }}
          >
            Run health check
          </WaButton>
        }
      />
      <WaStats
        items={[
          { label: 'Meta App', value: settings?.appConfigured ? 'Connected' : 'Missing', icon: 'IdentificationIcon', tone: settings?.appConfigured ? 'green' : 'rose' },
          { label: 'Embedded Signup', value: settings?.embeddedSignup ? 'Active' : 'Off', icon: 'LinkIcon', tone: settings?.embeddedSignup ? 'violet' : 'slate' },
          { label: 'Webhook', value: settings?.webhookConfigured ? 'Configured' : 'Missing', icon: 'ShareIcon', tone: settings?.webhookConfigured ? 'green' : 'amber' },
          { label: 'Client token', value: settings?.clientToken ? 'Stored' : 'Missing', icon: 'KeyIcon', tone: settings?.clientToken ? 'green' : 'rose' },
        ]}
      />
      <WaPanel title="Connection" icon="Cog6ToothIcon">
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          <OpsOverviewField label="Graph API version">{settings?.graphVersion || 'Not set'}</OpsOverviewField>
          <OpsOverviewField label="Meta App">{settings?.appConfigured ? 'Connected' : 'Missing'}</OpsOverviewField>
          <OpsOverviewField label="Embedded Signup">{settings?.embeddedSignup ? 'Active' : 'Not configured'}</OpsOverviewField>
          <OpsOverviewField label="Webhook">{settings?.webhookConfigured ? 'Configured' : 'Missing'}</OpsOverviewField>
          <OpsOverviewField label="System integration">{settings?.systemToken ? 'Connected' : 'Missing token'}</OpsOverviewField>
          <OpsOverviewField label="Credit sharing">{settings?.creditSharing ? 'Enabled' : 'Disabled'}</OpsOverviewField>
          <OpsOverviewField label="Last Meta request">{when(settings?.lastApi?.created_at)}</OpsOverviewField>
          <OpsOverviewField label="Last webhook">{when(settings?.lastWebhook?.received_at)}</OpsOverviewField>
        </div>
      </WaPanel>
      <WaPanel title="Permissions" icon="ShieldCheckIcon">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="text-left py-2">Permission</th>
              <th className="text-left py-2">Required for</th>
              <th className="text-left py-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {(settings?.permissions || []).map((row: any) => (
              <tr key={row.permission} className="border-t">
                <td className="py-2 font-mono text-xs">{row.permission}</td>
                <td>{row.requiredFor}</td>
                <td><StatusPill value={settings?.systemToken ? 'Configured' : 'Unknown'} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </WaPanel>
      {health && (
        <WaPanel title="Health check result" icon="HeartIcon">
          <pre className="overflow-auto rounded-xl bg-slate-950 p-3 text-xs text-slate-100">{JSON.stringify(health, null, 2)}</pre>
        </WaPanel>
      )}
    </ProviderShell>
  );
}
