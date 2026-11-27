import { NextResponse } from 'next/server';
import { requireSuperAdmin } from '@/lib/admin/auth';
import { providerHasPermission, type WaPermission } from '@/lib/whatsapp-provider/permissions';
import { getPublicMetaSignupConfig, getMetaProviderConfig, META_PERMISSIONS } from '@/lib/whatsapp-provider/config';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient, getClient, getClientWorkspace, listClients, setClientStatus, syncClientFromMeta, updateClient } from '@/lib/whatsapp-provider/services/clients';
import { canAccessClient } from '@/lib/whatsapp-provider/client-access';
import { completeEmbeddedSignup, startOnboarding } from '@/lib/whatsapp-provider/services/onboarding';
import { syncSharedClientsFromMeta } from '@/lib/whatsapp-provider/services/partner-import';
import { getAnalytics, getProviderDashboard } from '@/lib/whatsapp-provider/services/dashboard';
import { cloneLibraryTemplate, listTemplates, reviewTemplate, saveTemplate, submitTemplateToMeta } from '@/lib/whatsapp-provider/services/templates';
import { maskWebhookPayload, processWebhookEvent } from '@/lib/whatsapp-provider/services/webhooks';
import { seedDemoProviderData } from '@/lib/whatsapp-provider/services/seed';
import { MetaWhatsAppService } from '@/lib/whatsapp-provider/meta/service';
import { readClientCredential } from '@/lib/whatsapp-provider/credentials';
import { writeAuditLog } from '@/lib/whatsapp-provider/audit';
import type { DateRangeKey, TemplateDraft } from '@/lib/whatsapp-provider/types';

export const dynamic = 'force-dynamic';

function deny() {
  return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
}

function need(role: string, permission: WaPermission) {
  return providerHasPermission(role, permission);
}

async function parseBody(request: Request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

async function guardClient(clientId: string | null, auth: { isSuperAdmin: boolean; user: { id: string } }) {
  if (!clientId) return NextResponse.json({ error: 'Select a client workspace' }, { status: 400 });
  const supabase = createAdminClient();
  const { data } = await supabase.from('wa_clients').select('id,assigned_manager_id,status').eq('id', clientId).neq('status', 'ARCHIVED').maybeSingle();
  if (!data) return NextResponse.json({ error: 'Client not found' }, { status: 404 });
  const { data: member } = await supabase.from('wa_client_users').select('id').eq('client_id', clientId).eq('user_id', auth.user.id).eq('status', 'ACTIVE').maybeSingle();
  if (!canAccessClient({ isSuperAdmin: auth.isSuperAdmin, userId: auth.user.id, assignedManagerId: data.assigned_manager_id, isMember: Boolean(member) })) {
    return NextResponse.json({ error: 'You do not have access to this client' }, { status: 403 });
  }
  return null;
}

async function assertOwned(table: string, id: string, clientId: string | null, auth: { isSuperAdmin: boolean; user: { id: string } }) {
  const denied = await guardClient(clientId, auth);
  if (denied) return denied;
  const supabase = createAdminClient();
  const { data } = await supabase.from(table).select('client_id').eq('id', id).maybeSingle();
  if (!data) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (!data.client_id || data.client_id !== clientId) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  return null;
}

async function listTable(table: string, searchCols: string[], request: Request, extra?: Record<string, string>, select = '*') {
  const url = new URL(request.url);
  const q = url.searchParams.get('q') || '';
  const page = Number(url.searchParams.get('page') || 1);
  const pageSize = Math.min(Number(url.searchParams.get('pageSize') || 100), 100);
  const from = (page - 1) * pageSize;
  const supabase = createAdminClient();
  let query = supabase.from(table).select(select, { count: 'exact' }).order('created_at', { ascending: false }).range(from, from + pageSize - 1);
  Object.entries(extra || {}).forEach(([key, value]) => {
    if (value) query = query.eq(key, value);
  });
  if (q && searchCols.length) query = query.or(searchCols.map((col) => `${col}.ilike.%${q}%`).join(','));
  const { data, count, error } = await query;
  if (error) throw new Error(error.message);
  return { rows: data || [], total: count || 0, page, pageSize };
}

export async function GET(request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const auth = await requireSuperAdmin();
  if ('error' in auth && auth.error) return auth.error;
  const path = (await ctx.params).path || [];
  const url = new URL(request.url);
  try {
    if (path[0] === 'dashboard') {
      return NextResponse.json(await getProviderDashboard((url.searchParams.get('range') as DateRangeKey) || 'last_7', url.searchParams.get('from') || undefined, url.searchParams.get('to') || undefined));
    }
    if (path[0] === 'clients' && path[1] && path[2] === undefined) {
      const denied = await guardClient(path[1], auth);
      if (denied) return denied;
      if (url.searchParams.get('view') === 'workspace') {
        const workspace = await getClientWorkspace(path[1], (url.searchParams.get('range') as DateRangeKey) || 'last_30');
        if (!workspace) return NextResponse.json({ error: 'Client not found' }, { status: 404 });
        return NextResponse.json({
          ...workspace,
          actions: {
            phone: need(auth.role, 'whatsapp.phone.register'),
            template: need(auth.role, 'whatsapp.template.create'),
            message: need(auth.role, 'whatsapp.message.send'),
            campaign: need(auth.role, 'whatsapp.campaign.launch'),
            automation: need(auth.role, 'whatsapp.client.update'),
          },
        });
      }
      return NextResponse.json(await getClient(path[1]));
    }
    if (path[0] === 'clients') {
      return NextResponse.json(await listClients({
        q: url.searchParams.get('q') || undefined,
        status: url.searchParams.get('status') || undefined,
        page: Number(url.searchParams.get('page') || 1),
        pageSize: Number(url.searchParams.get('pageSize') || 25),
        health: url.searchParams.get('health') || undefined,
        connection: url.searchParams.get('connection') || undefined,
        onboarding: url.searchParams.get('onboarding') || undefined,
        sort: url.searchParams.get('sort') || undefined,
      }));
    }
    if (path[0] === 'signup-config') return NextResponse.json(getPublicMetaSignupConfig());
    if (path[0] === 'templates' && path[1] !== 'library') {
      const clientId = url.searchParams.get('clientId');
      const denied = await guardClient(clientId, auth);
      if (denied) return denied;
      return NextResponse.json(await listTemplates({ tab: url.searchParams.get('tab') || undefined, q: url.searchParams.get('q') || undefined, clientId: clientId || undefined, page: Number(url.searchParams.get('page') || 1) }));
    }
    if (path[0] === 'templates' && path[1] === 'library') {
      const supabase = createAdminClient();
      const { data } = await supabase.from('wa_template_library').select('*').order('category');
      return NextResponse.json({ rows: data || [] });
    }
    const clientScoped: Record<string, { table: string; search: string; select?: string }> = {
      wabas: { table: 'wa_business_accounts', search: 'name,waba_id' },
      phones: { table: 'wa_phone_numbers', search: 'display_phone_number,verified_name,phone_number_id' },
      messages: {
        table: 'wa_messages',
        search: 'wamid,status,type',
        select: 'id,wamid,direction,type,status,created_at,error_message,content_json,wa_contacts(name,phone),wa_phone_numbers(display_phone_number),wa_templates(name)',
      },
      contacts: { table: 'wa_contacts', search: 'name,phone,email' },
      alerts: { table: 'wa_alerts', search: 'title,type,severity' },
      webhooks: { table: 'wa_webhook_events', search: 'event_type,event_key,waba_id' },
      'api-logs': { table: 'wa_api_logs', search: 'operation,endpoint,status' },
      audit: { table: 'wa_audit_logs', search: 'action,resource_type' },
    };
    if (clientScoped[path[0]]) {
      const clientId = url.searchParams.get('clientId');
      const denied = await guardClient(clientId, auth);
      if (denied) return denied;
      const scope = clientScoped[path[0]];
      return NextResponse.json(await listTable(scope.table, scope.search.split(','), request, { client_id: clientId || '' }, scope.select));
    }
    if (path[0] === 'inbox') {
      const clientId = url.searchParams.get('clientId');
      const denied = await guardClient(clientId, auth);
      if (denied) return denied;
      const supabase = createAdminClient();
      const { data: conversations } = await supabase.from('wa_conversations').select('*, wa_contacts(name,phone)').eq('client_id', clientId).order('last_message_at', { ascending: false }).limit(100);
      const conversationId = url.searchParams.get('conversationId');
      let messages: unknown[] = [];
      if (conversationId) {
        const owned = (conversations || []).some((row) => row.id === conversationId);
        if (!owned) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        const result = await supabase.from('wa_messages').select('*').eq('client_id', clientId).eq('conversation_id', conversationId).order('created_at', { ascending: true }).limit(200);
        messages = result.data || [];
      }
      return NextResponse.json({ conversations: conversations || [], messages });
    }
    if (path[0] === 'analytics') {
      const clientId = url.searchParams.get('clientId');
      const denied = await guardClient(clientId, auth);
      if (denied) return denied;
      return NextResponse.json(await getAnalytics({ range: (url.searchParams.get('range') as DateRangeKey) || 'this_month', from: url.searchParams.get('from') || undefined, to: url.searchParams.get('to') || undefined, clientId: clientId || undefined, groupBy: url.searchParams.get('groupBy') || 'type' }));
    }
    if (path[0] === 'quality') {
      const clientId = url.searchParams.get('clientId');
      const denied = await guardClient(clientId, auth);
      if (denied) return denied;
      const supabase = createAdminClient();
      const { data: phones } = await supabase.from('wa_phone_numbers').select('*, wa_clients(name)').eq('client_id', clientId).order('quality_rating');
      const phoneIds = (phones || []).map((phone) => phone.id);
      const { data: history } = phoneIds.length
        ? await supabase.from('wa_phone_quality_history').select('*, wa_phone_numbers(display_phone_number, client_id)').in('phone_number_id', phoneIds).order('occurred_at', { ascending: false }).limit(50)
        : { data: [] };
      return NextResponse.json({ phones: phones || [], history: history || [] });
    }
    if (path[0] === 'notifications') {
      const supabase = createAdminClient();
      const { data } = await supabase.from('wa_notifications').select('*').order('created_at', { ascending: false }).limit(40);
      return NextResponse.json({ rows: data || [] });
    }
    if (path[0] === 'search') {
      const q = url.searchParams.get('q') || '';
      const supabase = createAdminClient();
      const [clients, phones, templates, messages, campaigns, contacts] = await Promise.all([
        supabase.from('wa_clients').select('id,name,meta_business_id').or(`name.ilike.%${q}%,meta_business_id.ilike.%${q}%`).limit(8),
        supabase.from('wa_phone_numbers').select('id,display_phone_number,phone_number_id,waba_id').or(`display_phone_number.ilike.%${q}%,phone_number_id.ilike.%${q}%,waba_id.ilike.%${q}%`).limit(8),
        supabase.from('wa_templates').select('id,name,client_id').ilike('name', `%${q}%`).limit(8),
        supabase.from('wa_messages').select('id,wamid,client_id').ilike('wamid', `%${q}%`).limit(8),
        supabase.from('wa_campaigns').select('id,name,client_id').ilike('name', `%${q}%`).limit(8),
        supabase.from('wa_contacts').select('id,name,phone,client_id').or(`name.ilike.%${q}%,phone.ilike.%${q}%`).limit(8),
      ]);
      return NextResponse.json({
        clients: clients.data || [],
        phones: phones.data || [],
        templates: templates.data || [],
        messages: messages.data || [],
        campaigns: campaigns.data || [],
        contacts: contacts.data || [],
      });
    }
    if (path[0] === 'settings') {
      const clientId = url.searchParams.get('clientId');
      const denied = await guardClient(clientId, auth);
      if (denied) return denied;
      const cfg = getMetaProviderConfig();
      const supabase = createAdminClient();
      const [{ data: lastApi }, { data: lastWebhook }, token] = await Promise.all([
        supabase.from('wa_api_logs').select('created_at,status').eq('client_id', clientId).order('created_at', { ascending: false }).limit(1),
        supabase.from('wa_webhook_events').select('created_at,received_at,processing_status').eq('client_id', clientId).order('received_at', { ascending: false }).limit(1),
        readClientCredential(clientId || '', 'user_access_token').catch(() => null),
      ]);
      return NextResponse.json({
        graphVersion: cfg.graphVersion || null,
        appConfigured: Boolean(cfg.appId),
        embeddedSignup: Boolean(cfg.embeddedSignupConfigId),
        webhookConfigured: Boolean(cfg.webhookVerifyToken && cfg.webhookCallbackUrl),
        systemToken: Boolean(cfg.systemUserAccessToken),
        creditSharing: cfg.creditSharingEnabled,
        permissions: META_PERMISSIONS,
        clientToken: Boolean(token?.value),
        lastApi: lastApi?.[0] || null,
        lastWebhook: lastWebhook?.[0] || null,
      });
    }
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed' }, { status: 500 });
  }
}

export async function POST(request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const auth = await requireSuperAdmin();
  if ('error' in auth && auth.error) return auth.error;
  const path = (await ctx.params).path || [];
  const body = await parseBody(request);
  try {
    if (path[0] === 'clients' && path[1] === 'sync-shared') {
      if (!need(auth.role, 'whatsapp.onboarding.manage')) return deny();
      return NextResponse.json(await syncSharedClientsFromMeta());
    }
    if (path[0] === 'clients' && !path[1]) {
      if (!need(auth.role, 'whatsapp.client.create')) return deny();
      return NextResponse.json(await createClient(body, auth.user.id));
    }
    if (path[0] === 'clients' && path[2] === 'sync') {
      const denied = await guardClient(path[1], auth);
      if (denied) return denied;
      await syncClientFromMeta(path[1], auth.user.id);
      return NextResponse.json({ ok: true });
    }
    if (path[0] === 'onboarding' && path[1] === 'start') {
      return NextResponse.json(await startOnboarding(String(body.clientId)));
    }
    if (path[0] === 'onboarding' && path[1] === 'embedded-signup') {
      if (!need(auth.role, 'whatsapp.onboarding.manage')) return deny();
      const result = await completeEmbeddedSignup({
        clientId: String(body.clientId),
        code: body.code,
        wabaId: body.wabaId,
        phoneNumberId: body.phoneNumberId,
        businessId: body.businessId,
        actorId: auth.user.id,
      });
      return NextResponse.json(result);
    }
    if (path[0] === 'templates' && !path[1]) {
      if (!need(auth.role, 'whatsapp.template.create')) return deny();
      const denied = await guardClient(body.clientId || null, auth);
      if (denied) return denied;
      return NextResponse.json(await saveTemplate({ ...(body as TemplateDraft), clientId: body.clientId, actorId: auth.user.id }, Boolean(body.draft ?? true)));
    }
    if (path[0] === 'templates' && path[2] === 'review') {
      if (!need(auth.role, 'whatsapp.template.internal_approve')) return deny();
      const owned = await assertOwned('wa_templates', path[1], body.clientId || null, auth);
      if (owned) return owned;
      await reviewTemplate(path[1], body.decision, body.comments || '', auth.user.id);
      return NextResponse.json({ ok: true });
    }
    if (path[0] === 'templates' && path[2] === 'submit') {
      if (!need(auth.role, 'whatsapp.template.submit_meta')) return deny();
      const owned = await assertOwned('wa_templates', path[1], body.clientId || null, auth);
      if (owned) return owned;
      return NextResponse.json(await submitTemplateToMeta(path[1], auth.user.id));
    }
    if (path[0] === 'templates' && path[1] === 'library' && path[2] === 'use') {
      const denied = await guardClient(body.clientId || null, auth);
      if (denied) return denied;
      return NextResponse.json(await cloneLibraryTemplate(String(body.libraryId), String(body.clientId), auth.user.id));
    }
    if (path[0] === 'phones' && path[2] === 'register') {
      if (!need(auth.role, 'whatsapp.phone.register')) return deny();
      const supabase = createAdminClient();
      const { data: phone } = await supabase.from('wa_phone_numbers').select('*').eq('id', path[1]).maybeSingle();
      if (!phone) return NextResponse.json({ error: 'Phone not found' }, { status: 404 });
      const token = await readClientCredential(phone.client_id, 'user_access_token');
      const service = new MetaWhatsAppService({ clientId: phone.client_id, accessToken: token?.value });
      const result = await service.registerPhoneNumber(phone.phone_number_id, String(body.pin || ''));
      await writeAuditLog({ clientId: phone.client_id, actorUserId: auth.user.id, action: 'phone.registered', resourceType: 'wa_phone', resourceId: phone.id });
      if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
      return NextResponse.json({ ok: true });
    }
    if (path[0] === 'test-message') {
      if (!need(auth.role, 'whatsapp.message.send')) return deny();
      const token = await readClientCredential(String(body.clientId), 'user_access_token');
      const service = new MetaWhatsAppService({ clientId: body.clientId, accessToken: token?.value });
      const result = await service.sendTemplateMessage(String(body.phoneNumberId), String(body.to), {
        name: body.templateName,
        language: { code: body.language || 'en' },
        components: body.components || [],
      });
      if (result.ok) {
        const supabase = createAdminClient();
        await supabase.from('wa_messages').insert({
          client_id: body.clientId,
          wamid: (result.data as { messages?: { id?: string }[] } | null)?.messages?.[0]?.id,
          direction: 'OUTBOUND',
          type: 'template',
          status: 'SENT',
          content_json: { test: true, to: body.to },
          sent_at: new Date().toISOString(),
        });
      }
      return NextResponse.json(result.ok ? { ok: true, wamid: (result.data as { messages?: { id?: string }[] })?.messages?.[0]?.id } : { error: result.error }, { status: result.ok ? 200 : 400 });
    }
    if (path[0] === 'alerts' && path[2]) {
      const owned = await assertOwned('wa_alerts', path[1], body.clientId || null, auth);
      if (owned) return owned;
      const supabase = createAdminClient();
      const patch: Record<string, unknown> = {};
      if (path[2] === 'acknowledge') {
        patch.status = 'ACKNOWLEDGED';
        patch.acknowledged_at = new Date().toISOString();
      }
      if (path[2] === 'resolve') {
        patch.status = 'RESOLVED';
        patch.resolved_at = new Date().toISOString();
      }
      if (path[2] === 'assign') {
        patch.status = 'ASSIGNED';
        patch.assigned_to = body.assignedTo;
      }
      if (path[2] === 'note') {
        await supabase.from('wa_alert_notes').insert({ alert_id: path[1], author_id: auth.user.id, note: body.note });
        return NextResponse.json({ ok: true });
      }
      await supabase.from('wa_alerts').update(patch).eq('id', path[1]);
      return NextResponse.json({ ok: true });
    }
    if (path[0] === 'webhooks' && path[2] === 'reprocess') {
      if (!need(auth.role, 'whatsapp.webhook.reprocess')) return deny();
      const owned = await assertOwned('wa_webhook_events', path[1], body.clientId || null, auth);
      if (owned) return owned;
      await processWebhookEvent(path[1]);
      await writeAuditLog({ actorUserId: auth.user.id, action: 'webhook.reprocessed', resourceType: 'wa_webhook_event', resourceId: path[1] });
      return NextResponse.json({ ok: true });
    }
    if (path[0] === 'webhooks' && path[2] === 'payload') {
      const owned = await assertOwned('wa_webhook_events', path[1], body.clientId || null, auth);
      if (owned) return owned;
      const supabase = createAdminClient();
      const { data } = await supabase.from('wa_webhook_events').select('payload_json,normalized_json').eq('id', path[1]).eq('client_id', body.clientId).maybeSingle();
      return NextResponse.json({ raw: maskWebhookPayload(data?.payload_json), normalized: data?.normalized_json });
    }
    if (path[0] === 'inbox' && path[1] === 'reply') {
      const denied = await guardClient(body.clientId || null, auth);
      if (denied) return denied;
      if (!need(auth.role, 'whatsapp.message.send') && !need(auth.role, 'whatsapp.inbox.reply')) return deny();
      const supabase = createAdminClient();
      const phoneId = String(body.phoneNumberId || '');
      const byMeta = await supabase.from('wa_phone_numbers').select('client_id,phone_number_id').eq('phone_number_id', phoneId).maybeSingle();
      const phone = byMeta.data || (await supabase.from('wa_phone_numbers').select('client_id,phone_number_id').eq('id', phoneId).maybeSingle()).data;
      if (!phone || phone.client_id !== body.clientId) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      const token = await readClientCredential(String(body.clientId), 'user_access_token');
      const service = new MetaWhatsAppService({ clientId: body.clientId, accessToken: token?.value });
      const result = await service.sendTextMessage(String(phone.phone_number_id), String(body.to), String(body.text || ''));
      return NextResponse.json(result.ok ? { ok: true } : { error: result.error }, { status: result.ok ? 200 : 400 });
    }
    if (path[0] === 'inbox' && path[1] === 'note') {
      const owned = await assertOwned('wa_conversations', String(body.conversationId || ''), body.clientId || null, auth);
      if (owned) return owned;
      const supabase = createAdminClient();
      await supabase.from('wa_conversation_notes').insert({ conversation_id: body.conversationId, client_id: body.clientId, author_id: auth.user.id, note: body.note });
      return NextResponse.json({ ok: true });
    }
    if (path[0] === 'contacts' && path[1] === 'import') {
      const supabase = createAdminClient();
      const rows = Array.isArray(body.rows) ? body.rows : [];
      let created = 0;
      for (const row of rows) {
        const phone = String(row.phone || '').replace(/\D/g, '');
        if (!phone || !body.clientId) continue;
        const { error } = await supabase.from('wa_contacts').upsert({ client_id: body.clientId, phone, name: row.name || null, email: row.email || null, source: 'CSV', opt_in_status: row.opt_in_status || 'UNKNOWN' }, { onConflict: 'client_id,phone' });
        if (!error) created += 1;
      }
      return NextResponse.json({ created });
    }
    if (path[0] === 'campaigns') {
      const denied = await guardClient(body.client_id || body.clientId || null, auth);
      if (denied) return denied;
      const supabase = createAdminClient();
      const { data, error } = await supabase.from('wa_campaigns').insert({ ...body, client_id: body.client_id || body.clientId, created_by: auth.user.id, status: body.status || 'DRAFT' }).select('*').single();
      if (error) throw new Error(error.message);
      return NextResponse.json(data);
    }
    if (path[0] === 'automations') {
      const supabase = createAdminClient();
      const { data, error } = await supabase.from('wa_automations').insert(body).select('*').single();
      if (error) throw new Error(error.message);
      return NextResponse.json(data);
    }
    if (path[0] === 'support') {
      const supabase = createAdminClient();
      const { data, error } = await supabase.from('wa_support_tickets').insert(body).select('*').single();
      if (error) throw new Error(error.message);
      return NextResponse.json(data);
    }
    if (path[0] === 'health') {
      const service = new MetaWhatsAppService();
      return NextResponse.json(await service.healthCheck(body.wabaId));
    }
    if (path[0] === 'seed') {
      return NextResponse.json(await seedDemoProviderData());
    }
    if (path[0] === 'export') {
      if (!need(auth.role, 'whatsapp.export')) return deny();
      const denied = await guardClient(body.clientId || null, auth);
      if (denied) return denied;
      const supabase = createAdminClient();
      const table = String(body.table || 'wa_messages');
      const allowed = ['wa_templates', 'wa_messages', 'wa_campaigns', 'wa_billing_accounts', 'wa_api_logs', 'wa_webhook_events'];
      if (!allowed.includes(table)) return NextResponse.json({ error: 'Unsupported export' }, { status: 400 });
      const { data } = await supabase.from(table).select('*').eq('client_id', body.clientId).limit(2000);
      return NextResponse.json({ rows: data || [] });
    }
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed' }, { status: 500 });
  }
}

export async function PATCH(request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const auth = await requireSuperAdmin();
  if ('error' in auth && auth.error) return auth.error;
  const path = (await ctx.params).path || [];
  const body = await parseBody(request);
  try {
    if (path[0] === 'clients' && path[1] && !path[2]) {
      if (!need(auth.role, 'whatsapp.client.update')) return deny();
      return NextResponse.json(await updateClient(path[1], body, auth.user.id));
    }
    if (path[0] === 'clients' && path[2] === 'status') {
      if (!need(auth.role, 'whatsapp.client.disable')) return deny();
      await setClientStatus(path[1], String(body.status), auth.user.id);
      return NextResponse.json({ ok: true });
    }
    if (path[0] === 'billing' && path[1]) {
      if (!need(auth.role, 'whatsapp.billing.update')) return deny();
      const supabase = createAdminClient();
      const { data, error } = await supabase.from('wa_billing_accounts').update(body).eq('id', path[1]).select('*').single();
      if (error) throw new Error(error.message);
      await writeAuditLog({ actorUserId: auth.user.id, action: 'billing.changed', resourceType: 'wa_billing', resourceId: path[1] });
      return NextResponse.json(data);
    }
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed' }, { status: 500 });
  }
}

export async function DELETE(request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const auth = await requireSuperAdmin();
  if ('error' in auth && auth.error) return auth.error;
  const path = (await ctx.params).path || [];
  try {
    if (path[0] === 'templates' && path[1]) {
      if (!need(auth.role, 'whatsapp.template.delete')) return deny();
      const url = new URL(request.url);
      const owned = await assertOwned('wa_templates', path[1], url.searchParams.get('clientId'), auth);
      if (owned) return owned;
      const supabase = createAdminClient();
      const { data } = await supabase.from('wa_templates').select('client_id,waba_id,name,meta_template_id').eq('id', path[1]).eq('client_id', url.searchParams.get('clientId')).maybeSingle();
      if (data?.waba_id && data.meta_template_id) {
        const token = await readClientCredential(data.client_id, 'user_access_token');
        const service = new MetaWhatsAppService({ clientId: data.client_id, accessToken: token?.value });
        await service.deleteTemplate(data.waba_id, data.name, data.meta_template_id);
      }
      await supabase.from('wa_templates').update({ internal_status: 'DELETED' }).eq('id', path[1]);
      await writeAuditLog({ clientId: data?.client_id, actorUserId: auth.user.id, action: 'template.deleted', resourceType: 'wa_template', resourceId: path[1] });
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed' }, { status: 500 });
  }
}
