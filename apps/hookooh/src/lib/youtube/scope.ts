import { AsyncLocalStorage } from 'node:async_hooks';
import { q } from '../finance/db';
import { FinanceNotFoundError } from '../finance/errors';

type YoutubeScope = { partnerId: string | null; saasAccountId: string | null };

const storage = new AsyncLocalStorage<YoutubeScope>();

export function currentYoutubePartnerId() {
  return storage.getStore()?.partnerId || null;
}

export function currentSaasAccountId() {
  return storage.getStore()?.saasAccountId || null;
}

export function withYoutubeContext<T>(scope: YoutubeScope, fn: () => Promise<T>) {
  return storage.run(scope, fn);
}

export function withYoutubePartner<T>(partnerId: string | null, fn: () => Promise<T>) {
  if (!partnerId && !currentSaasAccountId()) return fn();
  return storage.run({ partnerId, saasAccountId: currentSaasAccountId() }, fn);
}

/** Which portal issued the YouTube API call. An admin cookie must not override a partner page. */
export function youtubePortalFrom(explicit: string | null | undefined, referer: string | null | undefined) {
  if (explicit === 'partner' || explicit === 'admin' || explicit === 'saas') return explicit;
  try {
    const path = new URL(referer || '').pathname;
    if (path.startsWith('/partner/')) return 'partner' as const;
    if (path.startsWith('/admin/')) return 'admin' as const;
    if (path.startsWith('/youtube') || path.startsWith('/projects') || path.startsWith('/facebook') || path.startsWith('/instagram') || path.startsWith('/linkedin') || path.startsWith('/leads') || path.startsWith('/billing') || path.startsWith('/home') || path.startsWith('/superadmin') || path.startsWith('/admin')) return 'saas' as const;
  } catch {
    /* referer is not a URL */
  }
  return '' as const;
}

/** How a partner session may use a YouTube API path. Admin sessions are not filtered here. */
export function partnerYoutubeAccess(method: string, path: string[]) {
  const head = path[0] || '';
  if (head === 'session') return method === 'GET' ? 'allow' : 'deny';
  if (head === 'meta') return method === 'GET' ? 'allow' : 'deny';
  if (head === 'home' || head === 'dashboard') return method === 'GET' ? 'allow' : 'deny';
  if (head === 'settings') return method === 'GET' || method === 'POST' || method === 'PATCH' ? 'allow' : 'deny';
  if (head === 'ai-training') return method === 'GET' || method === 'POST' || method === 'DELETE' ? 'allow' : 'deny';
  if (head === 'quick') return method === 'GET' ? 'allow' : 'deny';
  if (head === 'platforms') return method === 'GET' || method === 'POST' || method === 'PATCH' || method === 'DELETE' ? 'allow' : 'deny';
  if (head === 'research-reports' || head === 'research-sessions') return method === 'GET' ? 'allow' : 'deny';
  if (head === 'access') return method === 'GET' ? 'allow' : 'deny';
  if (head === 'projects') {
    if (!path[1]) return method === 'GET' || method === 'POST' ? 'allow' : 'deny';
    return 'project';
  }
  if (head === 'channels' && method === 'GET' && path[1] === 'search') return 'allow';
  if (head === 'channels' && method === 'POST' && path[1] === 'resolve') return 'allow';
  if (head === 'channels' && method === 'POST' && path[2] === 'refresh' && path[1]) return 'channel';
  if (head === 'channels' && path[1] && path[1] !== 'resolve' && path[1] !== 'search' && (method === 'GET' || method === 'PATCH')) return 'channel';
  if (head === 'videos' && method === 'POST' && path[1] === 'refresh') return 'videos';
  if (head === 'reports' && method === 'POST' && path[1] === 'export') return 'export';
  return 'deny';
}

/** Resolve project by UUID, project_code, or name slug. Returns the project UUID. */
export async function assertYoutubeProject(projectId: string): Promise<string> {
  if (!projectId) throw new FinanceNotFoundError('Research project not found');
  const partnerId = currentYoutubePartnerId();
  const saasAccountId = currentSaasAccountId();
  const values: unknown[] = [projectId];
  const where = [`(
    id::text = $1
    OR lower(COALESCE(project_code, '')) = lower($1)
    OR lower(regexp_replace(regexp_replace(COALESCE(name, ''), '[^a-zA-Z0-9]+', '-', 'g'), '(^-+|-+$)', '', 'g')) = lower($1)
  )`];
  if (saasAccountId) {
    values.push(saasAccountId);
    where.push(`saas_account_id=$${values.length}`);
  } else if (partnerId) {
    values.push(partnerId);
    where.push(`partner_id=$${values.length}`);
    where.push('saas_account_id IS NULL');
  }
  const { rows } = await q<{ id: string }>(
    undefined,
    `SELECT id FROM youtube_research_projects
     WHERE ${where.join(' AND ')}
     ORDER BY CASE WHEN id::text = $1 THEN 0 ELSE 1 END, updated_at DESC NULLS LAST
     LIMIT 1`,
    values,
  );
  if (!rows[0]) throw new FinanceNotFoundError('Research project not found');
  return String(rows[0].id);
}

export async function assertYoutubeChannel(channelId: string) {
  const partnerId = currentYoutubePartnerId();
  const saasAccountId = currentSaasAccountId();
  if ((!partnerId && !saasAccountId) || !channelId) return;
  const extra = saasAccountId ? 'p.saas_account_id=$2' : 'p.partner_id=$2';
  const owner = saasAccountId || partnerId;
  const { rows } = await q(
    undefined,
    `SELECT 1
     FROM youtube_project_channels pc
     JOIN youtube_research_projects p ON p.id = pc.project_id
     WHERE pc.channel_id=$1 AND ${extra}
     LIMIT 1`,
    [channelId, owner]
  );
  if (!rows[0]) throw new FinanceNotFoundError('Channel not found');
}

export async function assertYoutubeVideos(ids: unknown) {
  const partnerId = currentYoutubePartnerId();
  const saasAccountId = currentSaasAccountId();
  if (!partnerId && !saasAccountId) return;
  const list = Array.isArray(ids) ? [...new Set(ids.map(String).filter(Boolean))] : [];
  if (!list.length) throw new FinanceNotFoundError('Video not found');
  const extra = saasAccountId ? 'p.saas_account_id=$2' : 'p.partner_id=$2';
  const owner = saasAccountId || partnerId;
  const { rows } = await q<{ count: string }>(
    undefined,
    `SELECT COUNT(DISTINCT v.id)::text AS count
     FROM youtube_videos v
     JOIN youtube_project_channels pc ON pc.channel_id = v.channel_id
     JOIN youtube_research_projects p ON p.id = pc.project_id
     WHERE v.id = ANY($1::uuid[]) AND ${extra}`,
    [list, owner]
  );
  if (Number(rows[0]?.count || 0) !== list.length) throw new FinanceNotFoundError('Video not found');
}

export async function protectPartnerScope(method: string, path: string[], body?: Record<string, unknown>) {
  if (!currentYoutubePartnerId() && !currentSaasAccountId()) return;
  const access = partnerYoutubeAccess(method, path);
  if (access === 'deny') throw new FinanceNotFoundError('Not found');
  if (access === 'project') await assertYoutubeProject(path[1]);
  if (access === 'channel') await assertYoutubeChannel(path[1]);
  if (access === 'videos') await assertYoutubeVideos(body?.ids);
  if (access === 'export') {
    const projectId = String(body?.project_id || body?.projectId || '');
    if (!projectId) throw new FinanceNotFoundError('Research project not found');
    await assertYoutubeProject(projectId);
  }
}
