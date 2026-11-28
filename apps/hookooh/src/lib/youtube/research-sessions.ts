import { q } from '@/lib/finance/db';
import { FinanceConflictError, FinanceNotFoundError, FinanceValidationError } from '@/lib/finance/errors';
import { presentChannel, presentVideo } from '@/lib/youtube/mask';
import { asPlatform, platformCopy, titleCase } from '@/lib/research/platforms';
import { connectedFacebookPageIds } from '@/lib/research/facebook-tokens';
import { currentSaasAccountId, currentYoutubePartnerId } from '@/lib/youtube/scope';
import { ensureChannel, startImport } from '@/lib/youtube/service';
import { requireProject } from '@/lib/youtube/projects';
import { categoryLabel, contentLabel } from '@/lib/youtube/parse';
import { MAX_PROJECT_COMPETITORS } from '@/lib/youtube/workspace-nav';

const SESSION_STATUSES = new Set([
  'new',
  'competitors_selected',
  'fetching',
  'data_fetched',
  'analyzing',
  'analysis_completed',
  'failed',
]);

function statusOf(value: unknown, fallback = 'new') {
  const raw = String(value || fallback);
  if (!SESSION_STATUSES.has(raw)) throw new FinanceValidationError('Invalid research session status.');
  return raw;
}

async function loadSession(sessionId: string) {
  const { rows } = await q(undefined, `SELECT * FROM youtube_research_sessions WHERE id=$1`, [sessionId]);
  if (!rows[0]) throw new FinanceNotFoundError('Research session not found.');
  await requireProject(String(rows[0].project_id));
  return rows[0] as Record<string, unknown>;
}

export async function createResearchSession(projectId: string, body: Record<string, unknown>, userId: string) {
  const project = await requireProject(projectId);
  const id = String(project.id);
  const platform = asPlatform(body.platform || project.platform || 'youtube');
  const { rows } = await q(
    undefined,
    `INSERT INTO youtube_research_sessions (project_id, platform, status, created_by, saas_account_id, partner_id)
     VALUES ($1,$2,'new',$3,$4,$5) RETURNING *`,
    [id, platform, userId, currentSaasAccountId(), currentYoutubePartnerId()]
  );
  return shapeSession(rows[0] as Record<string, unknown>);
}

export async function listResearchSessions(projectId: string) {
  const project = await requireProject(projectId);
  const id = String(project.id);
  const { rows } = await q(
    undefined,
    `SELECT s.*,
       (SELECT COUNT(*)::int FROM youtube_research_session_channels c WHERE c.session_id=s.id) AS competitor_count,
       (SELECT COUNT(*)::int FROM youtube_research_session_videos v WHERE v.session_id=s.id) AS video_count
     FROM youtube_research_sessions s
     WHERE s.project_id=$1
     ORDER BY s.created_at DESC
     LIMIT 100`,
    [id]
  );
  return rows.map((row) => shapeSession(row as Record<string, unknown>));
}

export async function getResearchSession(sessionId: string) {
  const session = await loadSession(sessionId);
  const { rows } = await q<{
    competitor_count: string;
    video_count: string;
    analysis_count: string;
    report_count: string;
    latest_analysis_id: string | null;
  }>(
    undefined,
    `SELECT
       (SELECT COUNT(*)::text FROM youtube_research_session_channels c WHERE c.session_id=$1) AS competitor_count,
       (SELECT COUNT(*)::text FROM youtube_research_session_videos v WHERE v.session_id=$1) AS video_count,
       (SELECT COUNT(*)::text FROM youtube_ai_analyses a WHERE a.session_id=$1) AS analysis_count,
       (SELECT COUNT(*)::text FROM youtube_research_reports r WHERE r.session_id=$1) AS report_count,
       (SELECT a.id::text FROM youtube_ai_analyses a WHERE a.session_id=$1 ORDER BY a.created_at DESC LIMIT 1) AS latest_analysis_id`,
    [sessionId]
  ).catch(() => ({
    rows: [{ competitor_count: '0', video_count: '0', analysis_count: '0', report_count: '0', latest_analysis_id: null }],
  }));
  const extras = rows[0] || {
    competitor_count: '0',
    video_count: '0',
    analysis_count: '0',
    report_count: '0',
    latest_analysis_id: null,
  };
  return shapeSession({
    ...session,
    competitor_count: Number(extras.competitor_count || 0),
    video_count: Number(extras.video_count || 0),
    analysis_count: Number(extras.analysis_count || 0),
    report_count: Number(extras.report_count || 0),
    latest_analysis_id: extras.latest_analysis_id,
  });
}

function shapeSession(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    project_id: String(row.project_id),
    platform: asPlatform(row.platform),
    status: String(row.status || 'new'),
    created_by: row.created_by || null,
    fetched_at: row.fetched_at || null,
    created_at: row.created_at || null,
    updated_at: row.updated_at || null,
    competitor_count: Number(row.competitor_count || 0),
    video_count: Number(row.video_count || 0),
    analysis_count: Number(row.analysis_count || 0),
    report_count: Number(row.report_count || 0),
    latest_analysis_id: row.latest_analysis_id ? String(row.latest_analysis_id) : null,
  };
}

export async function updateResearchSession(sessionId: string, body: Record<string, unknown>) {
  const session = await loadSession(sessionId);
  const status = body.status !== undefined ? statusOf(body.status, String(session.status)) : String(session.status);
  const { rows } = await q(
    undefined,
    `UPDATE youtube_research_sessions SET status=$2, updated_at=NOW() WHERE id=$1 RETURNING *`,
    [sessionId, status]
  );
  return shapeSession(rows[0] as Record<string, unknown>);
}

export async function listSessionChannels(sessionId: string, userId?: string | null) {
  const session = await loadSession(sessionId);
  const platform = asPlatform(session.platform);
  const needsMeta = platform === 'facebook' || platform === 'instagram' || platform === 'meta_ads';
  const connected = needsMeta
    ? await connectedFacebookPageIds(userId).catch(() => new Set<string>())
    : new Set<string>();
  const { rows } = await q(
    undefined,
    `SELECT c.id, c.youtube_channel_id, c.channel_name, c.channel_handle, c.thumbnail_url, c.subscriber_count,
            c.video_count, c.platform, c.status, c.country, c.public_details, c.last_refreshed_at,
            sc.relationship, sc.created_at AS linked_at
     FROM youtube_research_session_channels sc
     JOIN youtube_channels c ON c.id=sc.channel_id
     WHERE sc.session_id=$1
     ORDER BY sc.created_at ASC`,
    [sessionId]
  );
  return rows.map((row) => {
    const handle = String(row.channel_handle || '').replace(/^@/, '');
    const pageId = String(row.youtube_channel_id || '');
    return {
      ...presentChannel(row as Record<string, unknown>),
      id: row.id,
      youtube_channel_id: row.youtube_channel_id,
      relationship: row.relationship,
      videos_imported: Number(row.video_count || 0),
      meta_connected: needsMeta
        ? connected.has(pageId.toLowerCase()) || Boolean(handle && connected.has(handle.toLowerCase()))
        : false,
    };
  });
}

export async function addSessionChannel(
  sessionId: string,
  input: string,
  userId: string,
  page?: unknown,
  platformOverride?: unknown,
) {
  const session = await loadSession(sessionId);
  if (['analysis_completed'].includes(String(session.status))) {
    /* Allow adding only before completion is fine; still allow for flexibility. */
  }
  const platform = asPlatform(platformOverride || session.platform);
  const channelId = await ensureChannel(input, userId, platform, page);
  const existing = await q(undefined, `SELECT channel_id FROM youtube_research_session_channels WHERE session_id=$1 AND channel_id=$2`, [sessionId, channelId]);
  if (existing.rows[0]) throw new FinanceConflictError('This channel is already in the research session.');
  const counted = await q<{ count: string }>(undefined, `SELECT COUNT(*)::text AS count FROM youtube_research_session_channels WHERE session_id=$1`, [sessionId]);
  if (Number(counted.rows[0]?.count || 0) >= MAX_PROJECT_COMPETITORS) {
    throw new FinanceValidationError(`This research already has ${MAX_PROJECT_COMPETITORS} competitors.`);
  }
  await q(
    undefined,
    `INSERT INTO youtube_research_session_channels (session_id, channel_id, relationship) VALUES ($1,$2,'competitor')`,
    [sessionId, channelId]
  );
  await q(
    undefined,
    `UPDATE youtube_research_sessions SET status='competitors_selected', updated_at=NOW() WHERE id=$1 AND status IN ('new','competitors_selected','failed')`,
    [sessionId]
  );
  return { channel_id: channelId, relationship: 'competitor', platform };
}

export async function removeSessionChannel(sessionId: string, channelId: string) {
  await loadSession(sessionId);
  const { rows } = await q(
    undefined,
    `DELETE FROM youtube_research_session_channels WHERE session_id=$1 AND channel_id=$2 RETURNING channel_id`,
    [sessionId, channelId]
  );
  if (!rows[0]) throw new FinanceNotFoundError('That channel is not in this research session.');
  await q(undefined, `DELETE FROM youtube_research_session_videos sv
    USING youtube_videos v
    WHERE sv.session_id=$1 AND sv.video_id=v.id AND v.channel_id=$2`, [sessionId, channelId]);
  const left = await q<{ count: string }>(undefined, `SELECT COUNT(*)::text AS count FROM youtube_research_session_channels WHERE session_id=$1`, [sessionId]);
  if (Number(left.rows[0]?.count || 0) === 0) {
    await q(undefined, `UPDATE youtube_research_sessions SET status='new', updated_at=NOW() WHERE id=$1`, [sessionId]);
  }
  return { ok: true };
}

export async function importSession(sessionId: string, body: Record<string, unknown>, userId: string) {
  const session = await loadSession(sessionId);
  const projectId = String(session.project_id);
  const copy = platformCopy(session.platform);
  const channels = await listSessionChannels(sessionId);
  const requested = Array.isArray(body.channel_ids) ? body.channel_ids.map(String).filter(Boolean) : [];
  const targets = (requested.length
    ? channels.filter((channel) => requested.includes(String(channel.id)) || requested.includes(String(channel.youtube_channel_id)))
    : channels
  ).map((channel) => String(channel.id));
  if (!targets.length) throw new FinanceValidationError(`Add at least one competitor ${copy.entity} before fetching.`);
  await q(undefined, `UPDATE youtube_research_sessions SET status='fetching', updated_at=NOW() WHERE id=$1`, [sessionId]);
  const results = await Promise.all(targets.map(async (channelId) => {
    try {
      const job = await startImport({ ...body, channel_id: channelId, project_id: projectId, mode: body.mode || 'available' }, userId);
      return { channel_id: channelId, status: job.status, inserted_count: job.inserted_count, updated_count: job.updated_count, skipped_count: job.skipped_count, error: job.error_summary || null };
    } catch (err) {
      return { channel_id: channelId, status: 'failed', inserted_count: 0, updated_count: 0, skipped_count: 0, error: err instanceof Error ? err.message : 'Import failed' };
    }
  }));

  await q(
    undefined,
    `INSERT INTO youtube_research_session_videos (session_id, video_id)
     SELECT $1, v.id
     FROM youtube_videos v
     WHERE v.channel_id = ANY($2::uuid[])
     ON CONFLICT DO NOTHING`,
    [sessionId, targets]
  );

  const failedAll = results.every((row) => row.status === 'failed');
  await q(
    undefined,
    `UPDATE youtube_research_sessions
     SET status=$2, fetched_at=CASE WHEN $2='data_fetched' THEN NOW() ELSE fetched_at END, updated_at=NOW()
     WHERE id=$1`,
    [sessionId, failedAll ? 'failed' : 'data_fetched']
  );

  const counted = await q<{ count: string }>(undefined, `SELECT COUNT(*)::text AS count FROM youtube_research_session_videos WHERE session_id=$1`, [sessionId]);
  return { channels: results.length, results, total: Number(counted.rows[0]?.count || 0) };
}

const SESSION_SORTS: Record<string, string> = {
  published_at: 'v.published_at DESC NULLS LAST',
  view_count: 'v.view_count DESC NULLS LAST',
  like_count: 'v.like_count DESC NULLS LAST',
  comment_count: 'v.comment_count DESC NULLS LAST',
  duration_seconds: 'v.duration_seconds DESC NULLS LAST',
  title: 'v.title ASC NULLS LAST',
};

function shapeSessionVideo(row: Record<string, unknown>) {
  const video = presentVideo(row);
  const platform = asPlatform(row.channel_platform || row.platform);
  const details = (video.public_details || row.public_details || {}) as Record<string, unknown>;
  const mediaType = String(details.media_type || '').toUpperCase();
  const copy = platformCopy(platform);
  return {
    ...video,
    id: row.id,
    relationship: row.relationship || 'competitor',
    category_label: categoryLabel(video.category_id as string | null),
    content_label: platform === 'youtube'
      ? contentLabel(video.duration_seconds as number | null, video.title as string | null, Array.isArray(video.tags) ? video.tags as string[] : null)
      : categoryLabel(video.category_id as string | null) || (mediaType ? titleCase(mediaType.toLowerCase()) : titleCase(copy.content)),
    channel_name: row.channel_name,
    channel_handle: row.channel_handle,
    channel_thumbnail_url: row.channel_thumbnail_url,
    channel_id: row.channel_id || row.channelId,
    youtube_channel_id: row.youtube_channel_id,
  };
}

export async function listSessionVideos(sessionId: string, params: {
  q?: string;
  channelIds?: string[];
  page?: number;
  pageSize?: number;
  sort?: string;
  from?: string;
  to?: string;
  content?: string;
  placement?: string;
  videoIds?: string[];
}) {
  await loadSession(sessionId);
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(params.pageSize) || 20));
  const values: unknown[] = [sessionId];
  const where = [`sv.session_id=$1`, `c.status='active'`];
  if (params.q?.trim()) {
    values.push(`%${params.q.trim()}%`);
    where.push(`(v.title ILIKE $${values.length} OR v.youtube_video_id ILIKE $${values.length})`);
  }
  if (params.channelIds?.length) {
    values.push(params.channelIds);
    where.push(`v.channel_id = ANY($${values.length}::uuid[])`);
  }
  if (params.videoIds?.length) {
    values.push(params.videoIds);
    where.push(`v.id = ANY($${values.length}::uuid[])`);
  }
  if (params.from) {
    values.push(params.from);
    where.push(`v.published_at >= $${values.length}::date`);
  }
  if (params.to) {
    values.push(params.to);
    where.push(`v.published_at < ($${values.length}::date + INTERVAL '1 day')`);
  }
  if (params.placement === 'paid') {
    where.push(`(v.has_paid_product_placement IS TRUE OR UPPER(COALESCE(v.category_id, '')) IN ('AD', 'BOOSTED'))`);
  }
  if (params.placement === 'organic') {
    where.push(`NOT (v.has_paid_product_placement IS TRUE OR UPPER(COALESCE(v.category_id, '')) IN ('AD', 'BOOSTED'))`);
  }
  const sort = SESSION_SORTS[params.sort || ''] || SESSION_SORTS.published_at;
  const fromSql = `FROM youtube_research_session_videos sv
    JOIN youtube_videos v ON v.id = sv.video_id
    JOIN youtube_channels c ON c.id = v.channel_id
    LEFT JOIN youtube_research_session_channels sc ON sc.session_id = sv.session_id AND sc.channel_id = c.id`;
  const whereSql = where.join(' AND ');
  const counted = await q<{ count: string }>(undefined, `SELECT COUNT(*)::text AS count ${fromSql} WHERE ${whereSql}`, values);
  values.push(pageSize, (page - 1) * pageSize);
  const { rows } = await q(
    undefined,
    `SELECT v.*, c.channel_name, c.channel_handle, c.thumbnail_url AS channel_thumbnail_url,
       c.youtube_channel_id, c.platform AS channel_platform, c.last_refreshed_at AS channel_refreshed_at,
       COALESCE(sc.relationship, 'competitor') AS relationship
     ${fromSql}
     WHERE ${whereSql}
     ORDER BY ${sort}
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );
  return {
    rows: rows.map((row) => shapeSessionVideo(row as Record<string, unknown>)),
    total: Number(counted.rows[0]?.count || 0),
    page,
    pageSize,
  };
}

/** Resolve selected session videos for analysis without requiring project channel links. */
export async function getSessionVideosByIds(sessionId: string, videoIds: string[]) {
  if (!videoIds.length) return [];
  const listed = await listSessionVideos(sessionId, { videoIds, page: 1, pageSize: Math.min(40, videoIds.length) });
  return listed.rows;
}
