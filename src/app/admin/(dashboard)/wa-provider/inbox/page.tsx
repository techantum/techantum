'use client';

import { useEffect, useState } from 'react';
import { adminTextareaClass } from '@/components/admin/AdminField';
import { useClientWorkspace, WorkspaceRedirect } from '@/components/admin/wa-provider/client-workspace-context';
import { ProviderShell, StatusPill, WaButton, WaPage, WaPanel, WaStats } from '@/components/admin/wa-provider/ProviderUi';

export default function InboxPage() {
  const workspace = useClientWorkspace();
  const clientId = workspace?.clientId || '';
  const [conversations, setConversations] = useState<any[]>([]);
  const [active, setActive] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [reply, setReply] = useState('');
  const [note, setNote] = useState('');

  const load = (conversationId?: string) => {
    if (!clientId) return;
    const params = new URLSearchParams({ clientId });
    if (conversationId) params.set('conversationId', conversationId);
    fetch(`/api/admin/wa-provider/inbox?${params.toString()}`)
      .then((r) => r.json())
      .then((body) => {
        setConversations(body.conversations || []);
        setMessages(body.messages || []);
      });
  };
  useEffect(() => { if (clientId) load(); }, [clientId]);
  if (!clientId) return <WorkspaceRedirect />;

  return (
    <ProviderShell>
      <WaPage title="Inbox" description="Conversations for this client. Internal notes are never sent to WhatsApp." icon="InboxIcon" />
      <WaStats
        items={[
          { label: 'Conversations', value: conversations.length, icon: 'InboxIcon', tone: 'violet' },
          { label: 'Open', value: conversations.filter((row) => String(row.status || '').toUpperCase() === 'OPEN').length, icon: 'ChatBubbleLeftRightIcon', tone: 'green' },
          { label: 'Waiting', value: conversations.filter((row) => String(row.status || '').toUpperCase() !== 'OPEN').length, icon: 'ClockIcon', tone: 'amber' },
          { label: 'Selected', value: active ? 1 : 0, icon: 'UserIcon', tone: 'sky' },
        ]}
      />
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <div className="xl:col-span-3">
        <WaPanel title="Conversations" icon="QueueListIcon">
          <div className="space-y-1 max-h-[520px] overflow-y-auto">
            {conversations.map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => {
                  setActive(row);
                  load(row.id);
                }}
                className={`w-full rounded-xl border px-3 py-2 text-left ${active?.id === row.id ? 'border-[#ddd6ff] bg-[#f7f5ff]' : 'border-[#ece9f6] bg-white'}`}
              >
                <p className="text-sm font-medium">{row.wa_contacts?.name || row.wa_contacts?.phone || 'Unknown'}</p>
                <p className="text-[11px] text-slate-500 truncate">{row.last_message_preview}</p>
              </button>
            ))}
          </div>
        </WaPanel>
        </div>
        <div className="xl:col-span-6">
          <WaPanel title={active?.wa_contacts?.name || 'Conversation'} icon="ChatBubbleLeftRightIcon">
            <div className="space-y-2 max-h-[360px] overflow-y-auto">
              {messages.map((message) => (
                <div key={message.id} className={`max-w-[80%] rounded-xl px-3 py-2 text-sm ${message.direction === 'INBOUND' ? 'bg-white border' : 'ml-auto bg-emerald-50 border border-emerald-100'}`}>
                  <p>{message.content_json?.text || message.type}</p>
                  <p className="text-[10px] text-slate-500 mt-1">{message.status}</p>
                </div>
              ))}
            </div>
            <textarea className={adminTextareaClass} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Reply to WhatsApp" />
            <WaButton
              onClick={async () => {
                await fetch('/api/admin/wa-provider/inbox/reply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId, to: active?.wa_contacts?.phone, text: reply, phoneNumberId: active?.phone_number_id }) });
                setReply('');
                load(active?.id);
              }}
            >
              Send
            </WaButton>
          </WaPanel>
        </div>
        <div className="xl:col-span-3">
        <WaPanel title="Contact" icon="UserIcon">
          <p className="text-sm">{active?.wa_contacts?.name || '—'}</p>
          <p className="text-xs text-slate-500">{active?.wa_contacts?.phone}</p>
          <StatusPill value={active?.status} />
          <textarea className={`${adminTextareaClass} mt-3`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Internal note" />
          <div className="mt-3">
          <WaButton
            variant="ghost"
            onClick={async () => {
              await fetch('/api/admin/wa-provider/inbox/note', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ conversationId: active?.id, clientId, note }) });
              setNote('');
            }}
          >
            Save internal note
          </WaButton>
          </div>
        </WaPanel>
        </div>
      </div>
    </ProviderShell>
  );
}
