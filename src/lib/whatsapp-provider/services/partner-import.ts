import { facebookLoginRedirectUri } from '@/lib/auth/public-origin';
import { createAdminClient } from '@/lib/supabase/admin';
import { writeAuditLog, notify } from '../audit';
import { getMetaProviderConfig } from '../config';
import { MetaWhatsAppService } from '../meta/service';
import { extractPartnerOnboardings, type PartnerOnboardingNotice } from '../webhook-parser';
import { upsertPhoneFromMeta, upsertWabaFromMeta } from './clients';
import { importMetaWorkspace } from './onboarding';

async function resolvePartnerBusinessId(service: MetaWhatsAppService) {
  const cfg = getMetaProviderConfig();
  if (cfg.businessId) return cfg.businessId;
  if (!cfg.wabaId) return '';
  const remote = await service.getWaba(cfg.wabaId);
  const owner = (remote.data as { owner_business_info?: { id?: string } } | null)?.owner_business_info?.id;
  return owner ? String(owner) : '';
}

export async function importSharedWaba(input: { wabaId: string; ownerBusinessId?: string; event?: string }) {
  const cfg = getMetaProviderConfig();
  const wabaId = input.wabaId.trim();
  if (!wabaId) return { skipped: true as const, reason: 'missing' };
  if (cfg.wabaId && wabaId === cfg.wabaId) return { skipped: true as const, reason: 'provider' };

  const supabase = createAdminClient();
  const existing = await supabase.from('wa_business_accounts').select('id,client_id').eq('waba_id', wabaId).maybeSingle();
  if (existing.data?.client_id) {
    return { skipped: false as const, created: false, clientId: existing.data.client_id as string, wabaId };
  }

  const service = new MetaWhatsAppService();
  const remote = await service.getWaba(wabaId);
  if (!remote.ok || !remote.data) {
    throw new Error(remote.error?.userMessage || 'Meta did not return the shared WhatsApp account.');
  }
  const waba = remote.data as Record<string, unknown>;
  const name = String(waba.name || 'WhatsApp client').slice(0, 160);
  const businessId = input.ownerBusinessId || String((waba.owner_business_info as { id?: string } | undefined)?.id || (waba.on_behalf_of_business_info as { id?: string } | undefined)?.id || '');

  const { data: client, error } = await supabase
    .from('wa_clients')
    .insert({
      name,
      legal_name: name,
      meta_business_id: businessId || null,
      status: 'ONBOARDING',
      onboarding_status: 'CLIENT_CREATED',
      meta_connection_status: 'WABA_LINKED',
    })
    .select('id')
    .single();
  if (error || !client) throw new Error(error?.message || 'Could not create the client.');

  await supabase.from('wa_billing_accounts').insert({ client_id: client.id, plan: 'BASIC' });
  const wabaRow = await upsertWabaFromMeta(client.id, { ...waba, id: wabaId, meta_business_id: businessId });
  const phones = await service.getPhoneNumbers(wabaId);
  let phoneCount = 0;
  for (const phone of phones.data || []) {
    await upsertPhoneFromMeta(client.id, wabaRow?.id || null, wabaId, phone as Record<string, unknown>);
    phoneCount += 1;
  }
  const subscribed = await service.subscribeWaba(wabaId);
  await supabase.from('wa_business_accounts').update({ webhook_subscribed: subscribed.ok }).eq('waba_id', wabaId);

  const ready = phoneCount > 0;
  await supabase
    .from('wa_clients')
    .update({
      meta_business_id: businessId || null,
      meta_connection_status: ready ? 'CONNECTED' : 'WABA_LINKED',
      onboarding_status: ready ? 'COMPLETED' : 'CLIENT_CREATED',
      status: ready ? 'ACTIVE' : 'ONBOARDING',
      last_synced_at: new Date().toISOString(),
    })
    .eq('id', client.id);

  await writeAuditLog({
    clientId: client.id,
    action: 'client.connected',
    resourceType: 'wa_client',
    resourceId: client.id,
    newValues: { source: input.event || 'partner_share', wabaId, phoneCount, businessId },
  });
  await notify({ clientId: client.id, type: 'onboarding.completed', title: `${name} was shared from Meta Embedded Signup` });
  return { skipped: false as const, created: true, clientId: client.id as string, wabaId, name, phoneCount };
}

export async function syncSharedClientsFromMeta() {
  const service = new MetaWhatsAppService();
  const businessId = await resolvePartnerBusinessId(service);
  if (!businessId) {
    return { businessId: '', rows: [] as Awaited<ReturnType<typeof importSharedWaba>>[], error: 'Partner business id is not available.' };
  }
  const listed = await service.getClientWabas(businessId);
  if (!listed.ok) {
    return { businessId, rows: [], error: listed.error?.userMessage || 'Meta did not return shared WhatsApp accounts.' };
  }
  const accounts = ((listed.data as { data?: Array<{ id?: string }> } | null)?.data || []).filter((row) => row.id);
  const rows = [];
  for (const account of accounts) {
    rows.push(await importSharedWaba({ wabaId: String(account.id), event: 'meta_sync' }));
  }
  return { businessId, rows, error: '' };
}

export async function importPartnerOnboardingPayload(payload: Record<string, unknown>) {
  const notices = extractPartnerOnboardings(payload);
  const rows = [];
  for (const notice of notices) {
    try {
      rows.push(await importSharedWaba(notice));
    } catch (err) {
      console.error('[wa-provider] partner onboarding import failed', notice.wabaId, err);
      rows.push({ skipped: true as const, reason: 'error', wabaId: notice.wabaId, error: err instanceof Error ? err.message : 'Import failed' });
    }
  }
  return rows;
}

export async function completeAnonymousHostedSignup(input: {
  code?: string;
  accessToken?: string;
  wabaId?: string;
  phoneNumberId?: string;
  businessId?: string;
  mode?: 'new' | 'existing';
}) {
  const cfg = getMetaProviderConfig();
  const service = new MetaWhatsAppService({ requireUserToken: true });
  let accessToken = input.accessToken || '';
  if (!accessToken && input.code) {
    if (!cfg.appSecret) {
      throw new Error('Meta returned an Embedded Signup code, but META_APP_SECRET is not configured.');
    }
    const exchanged = await service.exchangeAuthorizationCode(input.code, { redirectUri: facebookLoginRedirectUri() });
    if (!exchanged.ok || !exchanged.data?.access_token) {
      throw new Error(exchanged.error?.userMessage || 'Could not exchange the Meta authorization code.');
    }
    accessToken = exchanged.data.access_token;
  }

  if (accessToken) {
    const authed = new MetaWhatsAppService({ accessToken, requireUserToken: true });
    const discovered = await authed.discoverSignupAssets({
      businessId: input.businessId,
      wabaId: input.wabaId,
      phoneNumberId: input.phoneNumberId,
    });
    const ignored = cfg.wabaId ? [cfg.wabaId] : [];
    const customer = discovered.wabas.find((row) => String(row.id || '') && !ignored.includes(String(row.id)));
    const wabaId = String(customer?.id || (input.wabaId && !ignored.includes(input.wabaId) ? input.wabaId : '') || '');
    if (!wabaId) {
      throw new Error('Facebook connected, but Meta did not share a new WhatsApp Business Account with Techantum.');
    }
    const remote = await authed.getWaba(wabaId);
    const name = String((remote.data as { name?: string } | null)?.name || (customer as { name?: string } | undefined)?.name || 'WhatsApp client').slice(0, 160);
    const businessId = String((customer as { business_id?: string } | undefined)?.business_id || discovered.businessId || input.businessId || '');
    const supabase = createAdminClient();
    const { data: client, error } = await supabase
      .from('wa_clients')
      .insert({
        name,
        legal_name: name,
        meta_business_id: businessId || null,
        status: 'ONBOARDING',
        onboarding_status: 'CLIENT_CREATED',
        meta_connection_status: 'AUTHORIZED',
      })
      .select('id')
      .single();
    if (error || !client) throw new Error(error?.message || 'Could not create the client.');
    await supabase.from('wa_billing_accounts').insert({ client_id: client.id, plan: 'BASIC' });
    await authed.persistClientToken(client.id, accessToken);
    const result = await importMetaWorkspace({
      clientId: client.id,
      accessToken,
      wabaId,
      phoneNumberId: input.phoneNumberId || discovered.phoneNumberId,
      businessId,
      mode: input.mode,
      source: 'redirect',
      ignoreWabaIds: ignored,
    });
    return { clientId: client.id, ...result };
  }

  if (input.wabaId) {
    const imported = await importSharedWaba({ wabaId: input.wabaId, ownerBusinessId: input.businessId, event: 'hosted_redirect' });
    if ('skipped' in imported && imported.skipped) {
      throw new Error('Meta did not share a new WhatsApp Business Account with Techantum.');
    }
    return imported;
  }

  throw new Error('Meta did not return an authorization code. Finish Embedded Signup and return to Techantum.');
}

export type { PartnerOnboardingNotice };
