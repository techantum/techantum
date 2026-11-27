import { createAdminClient } from '@/lib/supabase/admin';

type SitePhone = { id: string; client_id: string; waba_id: string | null };

function sitePhoneNumberId() {
  return process.env.META_WHATSAPP_PHONE_NUMBER_ID?.trim() || process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || '';
}

async function sitePhone(): Promise<SitePhone | null> {
  const phoneNumberId = sitePhoneNumberId();
  if (!phoneNumberId) return null;
  const supabase = createAdminClient();
  const { data } = await supabase
    .from('wa_phone_numbers')
    .select('id,client_id,waba_id')
    .eq('phone_number_id', phoneNumberId)
    .maybeSingle();
  return data as SitePhone | null;
}

function providerStatus(direction: string, deliveryStatus?: string | null) {
  const value = String(deliveryStatus || '').toUpperCase();
  if (['SENT', 'DELIVERED', 'READ', 'FAILED', 'RECEIVED', 'QUEUED'].includes(value)) return value;
  return direction === 'INBOUND' ? 'RECEIVED' : 'SENT';
}

export async function mirrorSiteChatMessage(input: {
  phone: string;
  name?: string | null;
  wamid?: string | null;
  direction: 'INBOUND' | 'OUTBOUND';
  type?: string | null;
  text?: string | null;
  status?: string | null;
  createdAt?: string | null;
}) {
  const phoneRow = await sitePhone();
  if (!phoneRow || !input.phone) return;
  const supabase = createAdminClient();
  const now = input.createdAt || new Date().toISOString();
  const contact = await supabase
    .from('wa_contacts')
    .upsert(
      {
        client_id: phoneRow.client_id,
        phone: input.phone,
        name: input.name || null,
        source: 'WHATSAPP',
        last_interaction_at: now,
      },
      { onConflict: 'client_id,phone' }
    )
    .select('id')
    .single();
  if (!contact.data?.id) return;

  const existingConversation = await supabase
    .from('wa_conversations')
    .select('id')
    .eq('client_id', phoneRow.client_id)
    .eq('contact_id', contact.data.id)
    .order('last_message_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  let conversationId = existingConversation.data?.id as string | undefined;
  const preview = String(input.text || '').slice(0, 180);
  if (conversationId) {
    await supabase
      .from('wa_conversations')
      .update({
        last_message_at: now,
        last_message_preview: preview,
        status: 'OPEN',
        phone_number_id: phoneRow.id,
      })
      .eq('id', conversationId);
  } else {
    const created = await supabase
      .from('wa_conversations')
      .insert({
        client_id: phoneRow.client_id,
        contact_id: contact.data.id,
        phone_number_id: phoneRow.id,
        status: 'OPEN',
        unread_count: input.direction === 'INBOUND' ? 1 : 0,
        last_message_at: now,
        last_message_preview: preview,
      })
      .select('id')
      .single();
    conversationId = created.data?.id;
  }

  const wamid = input.wamid || null;
  if (wamid) {
    const existing = await supabase.from('wa_messages').select('id').eq('wamid', wamid).maybeSingle();
    if (existing.data?.id) {
      await supabase
        .from('wa_messages')
        .update({
          status: providerStatus(input.direction, input.status),
          conversation_id: conversationId || null,
          contact_id: contact.data.id,
        })
        .eq('id', existing.data.id);
      return;
    }
  }

  await supabase.from('wa_messages').insert({
    client_id: phoneRow.client_id,
    waba_id: phoneRow.waba_id,
    phone_number_id: phoneRow.id,
    contact_id: contact.data.id,
    conversation_id: conversationId || null,
    wamid,
    direction: input.direction,
    type: input.type || 'text',
    status: providerStatus(input.direction, input.status),
    content_json: { text: input.text || '' },
    created_at: now,
    received_at: input.direction === 'INBOUND' ? now : null,
    sent_at: input.direction === 'OUTBOUND' ? now : null,
  });
}

export async function backfillSiteInbox(clientId?: string) {
  const phoneRow = await sitePhone();
  if (!phoneRow) return { contacts: 0, conversations: 0, messages: 0 };
  if (clientId && phoneRow.client_id !== clientId) return { contacts: 0, conversations: 0, messages: 0 };
  const supabase = createAdminClient();
  const { data: contacts } = await supabase.from('whatsapp_contacts').select('id,phone_number,profile_name,first_name,last_contact_at,created_at');
  const contactMap = new Map<string, string>();
  for (const row of contacts || []) {
    if (!row.phone_number) continue;
    const saved = await supabase
      .from('wa_contacts')
      .upsert(
        {
          client_id: phoneRow.client_id,
          phone: row.phone_number,
          name: row.profile_name || row.first_name || null,
          source: 'WHATSAPP',
          last_interaction_at: row.last_contact_at || row.created_at,
        },
        { onConflict: 'client_id,phone' }
      )
      .select('id')
      .single();
    if (saved.data?.id) contactMap.set(row.id, saved.data.id);
  }

  const { data: conversations } = await supabase
    .from('whatsapp_conversations')
    .select('id,contact_id,status,last_inbound_at,last_outbound_at,updated_at,conversation_summary');
  const conversationMap = new Map<string, string>();
  for (const row of conversations || []) {
    const contactId = contactMap.get(row.contact_id);
    if (!contactId) continue;
    const lastAt = row.last_inbound_at || row.last_outbound_at || row.updated_at;
    const existing = await supabase
      .from('wa_conversations')
      .select('id')
      .eq('client_id', phoneRow.client_id)
      .eq('contact_id', contactId)
      .maybeSingle();
    if (existing.data?.id) {
      conversationMap.set(row.id, existing.data.id);
      continue;
    }
    const created = await supabase
      .from('wa_conversations')
      .insert({
        client_id: phoneRow.client_id,
        contact_id: contactId,
        phone_number_id: phoneRow.id,
        status: row.status === 'OPEN' ? 'OPEN' : 'RESOLVED',
        unread_count: 0,
        last_message_at: lastAt,
        last_message_preview: String(row.conversation_summary || '').slice(0, 180),
      })
      .select('id')
      .single();
    if (created.data?.id) conversationMap.set(row.id, created.data.id);
  }

  let copied = 0;
  const pageSize = 200;
  for (let from = 0; ; from += pageSize) {
    const { data: messages } = await supabase
      .from('whatsapp_messages')
      .select('id,conversation_id,contact_id,whatsapp_message_id,direction,message_type,text_content,delivery_status,created_at')
      .order('created_at', { ascending: true })
      .range(from, from + pageSize - 1);
    if (!messages?.length) break;
    for (const row of messages) {
      const contactId = contactMap.get(row.contact_id);
      if (!contactId) continue;
      const wamid = row.whatsapp_message_id || `local:${row.id}`;
      const existing = await supabase.from('wa_messages').select('id').eq('wamid', wamid).maybeSingle();
      if (existing.data?.id) continue;
      const direction = row.direction === 'INBOUND' ? 'INBOUND' : 'OUTBOUND';
      const { error } = await supabase.from('wa_messages').insert({
        client_id: phoneRow.client_id,
        waba_id: phoneRow.waba_id,
        phone_number_id: phoneRow.id,
        contact_id: contactId,
        conversation_id: conversationMap.get(row.conversation_id) || null,
        wamid,
        direction,
        type: row.message_type || 'text',
        status: providerStatus(direction, row.delivery_status),
        content_json: { text: row.text_content || '' },
        created_at: row.created_at,
        received_at: direction === 'INBOUND' ? row.created_at : null,
        sent_at: direction === 'OUTBOUND' ? row.created_at : null,
      });
      if (!error) copied += 1;
    }
    if (messages.length < pageSize) break;
  }
  return { contacts: contactMap.size, conversations: conversationMap.size, messages: copied };
}
