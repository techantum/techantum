import { cache } from 'react';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { publicAppUrl } from '@/lib/brand';
import { financeErrorResponse, fileResponse } from '@/lib/finance/http';
import { YoutubeApiError } from '@/lib/youtube/client';
import { firstNameFrom, researchHome } from '@/lib/youtube/home';
import { hasYoutubePermission, permissionsForRole, type YoutubePermission } from '@/lib/youtube/permissions';
import { FEATURE_YOUTUBE, resolveAccess } from '@/lib/saas/catalog';
import { getPlatformActor } from '@/lib/saas/session';
import { currentSaasAccountId, currentYoutubePartnerId, protectPartnerScope, withYoutubeContext, withYoutubePartner } from '@/lib/youtube/scope';
import { projectAnalysis, summarizeAnalysisVideo, summarizeProjectAnalysis } from '@/lib/youtube/analysis';
import {
  addProjectChannel,
  archiveProject,
  archiveProjectTopic,
  compareProjectChannels,
  compareProjectVideos,
  createProject,
  getProject,
  getProjectVideo,
  importProject,
  importProjectVideosFromUrls,
  listProjectChannels,
  listProjectTopics,
  listProjects,
  listProjectVideos,
  projectFilterOptions,
  projectOverview,
  projectVideoInsights,
  removeProjectChannel,
  saveProjectResearch,
  saveProjectTopic,
  setPrimaryChannel,
  updateProject,
  duplicateProject,
} from '@/lib/youtube/projects';
import {
  archiveResearchReport,
  createAiAnalysis,
  generateAiInsights,
  createResearchReport,
  deleteAiAnalysis,
  deleteResearchReport,
  getAiAnalysis,
  getResearchReport,
  listAiAnalyses,
  listQuickAnalyses,
  listQuickReports,
  listAccountResearchReports,
  listResearchReports,
  updateAiAction,
} from '@/lib/youtube/ai-research';
import { exportResearchReport } from '@/lib/youtube/ai-research-export';
import { deleteYoutubeTraining, importYoutubeTrainingFile, listYoutubeTraining, saveYoutubeTraining } from '@/lib/youtube/youtube-master';
import { exportResearch } from '@/lib/youtube/reports';
import {
  createFacebookOAuthState,
  facebookAuthUrl,
  facebookOAuthConfigured,
  facebookPagesForUser,
  facebookUserTokenFromCode,
} from '@/lib/research/facebook-oauth';
import { bindFacebookChannelIdentity, facebookOwnerKey, facebookPageMatches, saveFacebookPageTokens } from '@/lib/research/facebook-tokens';
import {
  createCatalogPlatform,
  deleteCatalogPlatform,
  listCatalogPlatforms,
  updateCatalogPlatform,
} from '@/lib/research/platform-catalog';
import { PREDEFINED_PLATFORMS } from '@/lib/research/platform-definitions';
import {
  addSessionChannel,
  createResearchSession,
  getResearchSession,
  importSession,
  listResearchSessions,
  listSessionChannels,
  listSessionVideos,
  removeSessionChannel,
  updateResearchSession,
} from '@/lib/youtube/research-sessions';
import {
  archiveTopic,
  compareChannels,
  dashboard,
  getChannel,
  getImport,
  getSettings,
  getVideo,
  grantsFor,
  listAccess,
  listChannels,
  listImports,
  listTopics,
  listVideos,
  previewImport,
  refreshChannel,
  refreshVideos,
  removeChannel,
  resolveChannel,
  searchChannels,
  retryImport,
  saveChannel,
  saveTopic,
  setAccess,
  startImport,
  applySavedMetaCredentials,
  testConnection,
  testMetaConnection,
  updateChannel,
  updateResearch,
  updateSettings,
  videoAnalytics,
} from '@/lib/youtube/service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 120;

function videoQuery(projectId: string, url: URL) {
  return {
    projectId,
    q: url.searchParams.get('q') || '',
    channelIds: (url.searchParams.get('channelIds') || '').split(',').filter(Boolean),
    topicId: url.searchParams.get('topicId') || '',
    tag: url.searchParams.get('tag') || '',
    categoryId: url.searchParams.get('categoryId') || '',
    from: url.searchParams.get('from') || '',
    to: url.searchParams.get('to') || '',
    minViews: url.searchParams.get('minViews') || '',
    maxViews: url.searchParams.get('maxViews') || '',
    minLikes: url.searchParams.get('minLikes') || '',
    maxLikes: url.searchParams.get('maxLikes') || '',
    minComments: url.searchParams.get('minComments') || '',
    maxComments: url.searchParams.get('maxComments') || '',
    minDuration: url.searchParams.get('minDuration') || '',
    maxDuration: url.searchParams.get('maxDuration') || '',
    content: url.searchParams.get('content') || '',
    placement: url.searchParams.get('placement') || '',
    sort: url.searchParams.get('sort') || '',
    page: Number(url.searchParams.get('page') || 1),
    pageSize: Number(url.searchParams.get('pageSize') || 20),
  };
}

function fail(err: unknown) {
  if (err instanceof YoutubeApiError) {
    return NextResponse.json({ error: err.message, code: err.code, googleStatus: err.googleStatus, googleReason: err.googleReason }, { status: err.status });
  }
  return financeErrorResponse(err);
}

const resolveYoutubeActor = cache(async () => {
  const actor = await getPlatformActor();
  if (!actor) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  if (actor.role === 'SUPER_ADMIN') {
    return {
      user: { id: actor.userId, email: actor.email } as { id: string; email?: string },
      role: 'SUPER_ADMIN',
      permissions: permissionsForRole('SUPER_ADMIN', []),
      partnerId: null as string | null,
      saasAccountId: null as string | null,
      displayName: firstNameFrom(actor.name, actor.email),
    };
  }
  const access = await resolveAccess(actor.account, actor.role);
  if (!access.has(FEATURE_YOUTUBE)) {
    return { error: NextResponse.json({ error: 'YouTube Research is not included in your package.' }, { status: 402 }) };
  }
  const grants = await grantsFor(actor.userId);
  return {
    user: { id: actor.userId, email: actor.email } as { id: string; email?: string },
    role: actor.role,
    permissions: permissionsForRole(actor.role, grants),
    partnerId: null as string | null,
    saasAccountId: actor.account?.id || null,
    displayName: firstNameFrom(actor.name, actor.email),
  };
});

async function gate(permission: YoutubePermission) {
  const auth = await resolveYoutubeActor();
  if ('error' in auth) return auth;
  if (!hasYoutubePermission(auth.role, auth.permissions, permission)) {
    return { error: NextResponse.json({ error: 'You do not have permission for this action' }, { status: 403 }) };
  }
  return auth;
}

function pathNeedsMeta(path: string[]) {
  const joined = path.join('/');
  return /facebook|instagram|meta|ads/.test(joined);
}

async function enterPartnerScope<T>(run: () => Promise<T>, path: string[] = []) {
  if (pathNeedsMeta(path)) await applySavedMetaCredentials();
  if (currentYoutubePartnerId() || currentSaasAccountId()) return run();
  try {
    const actor = await resolveYoutubeActor();
    if ('error' in actor) return actor.error as T;
    if (actor.saasAccountId) return withYoutubeContext({ partnerId: actor.partnerId, saasAccountId: actor.saasAccountId }, run);
    if (actor.partnerId) return withYoutubePartner(actor.partnerId, run);
    return run();
  } catch (err) {
    return fail(err) as T;
  }
}

async function readBody(request: Request) {
  const type = request.headers.get('content-type') || '';
  if (!type.includes('application/json')) return {};
  return request.json();
}

export async function GET(request: Request, context: { params: Promise<{ path?: string[] }> }) {
  const path = (await context.params).path || [];
  return enterPartnerScope(() => handleGet(request, context, path), path);
}

async function handleGet(request: Request, context: { params: Promise<{ path?: string[] }> }, preloadedPath?: string[]) {
  try {
    const path = preloadedPath || (await context.params).path || [];
    const url = new URL(request.url);
    await protectPartnerScope('GET', path);
    if (path[0] === 'meta' && path[1] === 'facebook' && path[2] === 'start') {
      const auth = await gate('youtube_research.channels.manage');
      if ('error' in auth && auth.error) return auth.error;
      await applySavedMetaCredentials();
      if (!facebookOAuthConfigured()) {
        const returnTo = url.searchParams.get('return') || '/facebook/posts';
        const dest = new URL(returnTo.startsWith('/') ? returnTo : '/facebook/posts', publicAppUrl());
        dest.searchParams.set('facebook_error', 'Facebook Login needs the Meta App Secret. Super Admin: open Business Research → Settings, paste META_APP_SECRET, add this callback URL in Meta, then connect the Page again.');
        return NextResponse.redirect(dest);
      }
      const state = createFacebookOAuthState();
      const returnTo = url.searchParams.get('return') || '/facebook/posts';
      const projectId = url.searchParams.get('projectId') || '';
      const response = NextResponse.redirect(facebookAuthUrl(state));
      response.cookies.set('hookooh_fb_oauth', JSON.stringify({ state, returnTo, projectId }), {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 600,
      });
      return response;
    }
    if (path[0] === 'meta' && path[1] === 'facebook' && path[2] === 'callback') {
      const auth = await resolveYoutubeActor();
      if ('error' in auth) {
        return NextResponse.redirect(new URL('/subscriber/login', publicAppUrl()));
      }
      const jar = await cookies();
      const packed = jar.get('hookooh_fb_oauth')?.value || '';
      let stored: { state?: string; returnTo?: string; projectId?: string } = {};
      try {
        stored = packed ? JSON.parse(packed) : {};
      } catch {
        stored = {};
      }
      const returnTo = stored.returnTo && stored.returnTo.startsWith('/') ? stored.returnTo : '/facebook/posts';
      const failUrl = new URL(returnTo, publicAppUrl());
      const clear = (response: NextResponse) => {
        response.cookies.set('hookooh_fb_oauth', '', { path: '/', maxAge: 0 });
        return response;
      };
      if (url.searchParams.get('error')) {
        failUrl.searchParams.set('facebook_error', url.searchParams.get('error_description') || 'Facebook login was cancelled.');
        return clear(NextResponse.redirect(failUrl));
      }
      if (!url.searchParams.get('code') || url.searchParams.get('state') !== stored.state) {
        failUrl.searchParams.set('facebook_error', 'Facebook login expired. Connect the Page again.');
        return clear(NextResponse.redirect(failUrl));
      }
      try {
        const token = await facebookUserTokenFromCode(url.searchParams.get('code') || '');
        const pages = await facebookPagesForUser(token);
        if (!pages.length) {
          failUrl.searchParams.set('facebook_error', 'This Facebook login has no Pages. Use a Page admin account.');
          return clear(NextResponse.redirect(failUrl));
        }
        await saveFacebookPageTokens(pages, facebookOwnerKey(auth.user.id), auth.user.id);
        if (stored.projectId) {
          const linked = await listProjectChannels(stored.projectId);
          for (const row of linked) {
            const match = pages.find((page) => facebookPageMatches(
              page,
              row.youtube_channel_id,
              row.channel_handle,
              row.channel_name,
            ));
            if (match?.id && row.id) await bindFacebookChannelIdentity(String(row.id), match);
          }
          const own = linked.find((row) => row.relationship === 'own');
          if (!own) {
            const match = pages[0];
            if (match?.id) {
              await addProjectChannel(stored.projectId, String(match.id), 'own', auth.user.id, {
                youtubeChannelId: match.id,
                channelName: match.name,
                channelHandle: match.username || null,
                channelUrl: `https://www.facebook.com/${match.username || match.id}`,
              });
            }
          }
        }
        failUrl.searchParams.set('facebook_connected', String(pages.length));
        return clear(NextResponse.redirect(failUrl));
      } catch (err) {
        failUrl.searchParams.set('facebook_error', err instanceof Error ? err.message : 'Could not connect Facebook Pages.');
        return clear(NextResponse.redirect(failUrl));
      }
    }
    if (path[0] === 'session') {
      const auth = await resolveYoutubeActor();
      if ('error' in auth) return auth.error;
      return NextResponse.json({ role: auth.role, permissions: auth.permissions, firstName: auth.displayName });
    }
    if (path[0] === 'quick' && path[1] === 'analyses') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await listQuickAnalyses());
    }
    if (path[0] === 'quick' && path[1] === 'reports') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await listQuickReports());
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'overview') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await projectOverview(path[1]));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'channels') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await listProjectChannels(path[1], auth.user.id));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'videos' && path[3]) {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await getProjectVideo(path[1], path[3]));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'videos') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await listProjectVideos(videoQuery(path[1], url)));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'topics') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await listProjectTopics(path[1]));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'compare' && path[3] === 'videos') {
      const auth = await gate('youtube_research.analytics.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await compareProjectVideos(path[1], (url.searchParams.get('ids') || '').split(',')));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'compare' && path[3] === 'channels') {
      const auth = await gate('youtube_research.competitors.view');
      if ('error' in auth && auth.error) return auth.error;
      const query = videoQuery(path[1], url);
      return NextResponse.json(await compareProjectChannels(path[1], (url.searchParams.get('ids') || '').split(','), {
        from: query.from,
        to: query.to,
        topicId: query.topicId,
        tag: query.tag,
        q: query.q,
        categoryId: query.categoryId,
        content: query.content,
        placement: query.placement,
        minViews: query.minViews,
        maxViews: query.maxViews,
        minDuration: query.minDuration,
        maxDuration: query.maxDuration,
      }));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'insights') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await projectVideoInsights(videoQuery(path[1], url)));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'filters') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await projectFilterOptions(path[1], (url.searchParams.get('channelIds') || '').split(',').filter(Boolean)));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'analysis') {
      const auth = await gate('youtube_research.analytics.view');
      if ('error' in auth && auth.error) return auth.error;
      const query = videoQuery(path[1], url);
      return NextResponse.json(await projectAnalysis(path[1], url.searchParams.get('lens') || 'why', url.searchParams.get('limit'), query));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'ai-analyses' && path[3]) {
      const auth = await gate('youtube_research.analytics.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await getAiAnalysis(path[1], path[3]));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'ai-analyses') {
      const auth = await gate('youtube_research.analytics.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await listAiAnalyses(path[1], {
        sessionId: url.searchParams.get('session') || url.searchParams.get('sessionId') || undefined,
      }));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'research-reports' && path[3] && path[4] === 'export') {
      const auth = await gate('youtube_research.reports.export');
      if ('error' in auth && auth.error) return auth.error;
      const file = await exportResearchReport(path[1], path[3]);
      return fileResponse(file.body, file.filename, file.mime);
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'research-reports' && path[3]) {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await getResearchReport(path[1], path[3]));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'research-reports') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json({
        rows: await listResearchReports(path[1], {
          sessionId: url.searchParams.get('session') || url.searchParams.get('sessionId') || undefined,
        }),
      });
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'research-sessions' && !path[3]) {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json({ rows: await listResearchSessions(path[1]) });
    }
    if (path[0] === 'research-sessions' && path[1] && path[2] === 'channels') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await listSessionChannels(path[1], auth.user.id));
    }
    if (path[0] === 'research-sessions' && path[1] && path[2] === 'videos') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await listSessionVideos(path[1], {
        q: url.searchParams.get('q') || '',
        channelIds: (url.searchParams.get('channelIds') || '').split(',').map((item) => item.trim()).filter(Boolean),
        page: Number(url.searchParams.get('page') || 1),
        pageSize: Number(url.searchParams.get('pageSize') || 20),
        sort: url.searchParams.get('sort') || 'published_at',
        from: url.searchParams.get('from') || '',
        to: url.searchParams.get('to') || '',
        content: url.searchParams.get('content') || '',
        placement: url.searchParams.get('placement') || '',
      }));
    }
    if (path[0] === 'research-sessions' && path[1] && !path[2]) {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await getResearchSession(path[1]));
    }
    if (path[0] === 'research-reports') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json({
        rows: await listAccountResearchReports({
          q: url.searchParams.get('q') || '',
          projectId: url.searchParams.get('projectId') || '',
          platform: url.searchParams.get('platform') || '',
          reportType: url.searchParams.get('reportType') || '',
          days: Number(url.searchParams.get('days') || 0) || undefined,
          sessionId: url.searchParams.get('session') || url.searchParams.get('sessionId') || undefined,
        }),
      });
    }
    if (path[0] === 'projects' && path[1]) {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await getProject(path[1], {
        lite: url.searchParams.get('lite') === '1' || url.searchParams.get('lite') === 'true',
      }));
    }
    if (path[0] === 'projects') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      const bucket = url.searchParams.get('bucket') || '';
      return NextResponse.json(await listProjects({
        q: url.searchParams.get('q') || '',
        status: url.searchParams.get('status') || (bucket ? '' : 'active'),
        bucket,
        lite: url.searchParams.get('lite') === '1' || url.searchParams.get('lite') === 'true',
        industry: url.searchParams.get('industry') || '',
        platform: url.searchParams.get('platform') || '',
        sort: url.searchParams.get('sort') || 'updated_desc',
        page: Number(url.searchParams.get('page') || 1),
        pageSize: Number(url.searchParams.get('pageSize') || 20),
      }));
    }
    if (path[0] === 'channels' && path[1] === 'search') {
      const auth = await gate('youtube_research.channels.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json({
        rows: await searchChannels(url.searchParams.get('q') || '', url.searchParams.get('platform') || 'youtube'),
      });
    }
    if (path[0] === 'channels' && path[1]) {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await getChannel(path[1]));
    }
    if (path[0] === 'channels') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await listChannels(url.searchParams.get('q') || '', url.searchParams.get('classification') || '', url.searchParams.get('status') || 'active'));
    }
    if (path[0] === 'imports' && path[1]) {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await getImport(path[1]));
    }
    if (path[0] === 'imports') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await listImports(url.searchParams.get('channelId') || ''));
    }
    if (path[0] === 'videos' && path[1]) {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await getVideo(path[1]));
    }
    if (path[0] === 'videos') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await listVideos({
        q: url.searchParams.get('q') || '',
        channelId: url.searchParams.get('channelId') || '',
        topicId: url.searchParams.get('topicId') || '',
        from: url.searchParams.get('from') || '',
        to: url.searchParams.get('to') || '',
        sort: url.searchParams.get('sort') || '',
        page: Number(url.searchParams.get('page') || 1),
        pageSize: Number(url.searchParams.get('pageSize') || 20),
      }));
    }
    if (path[0] === 'topics') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await listTopics(url.searchParams.get('all') === '1'));
    }
    if (path[0] === 'home') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await researchHome());
    }
    if (path[0] === 'dashboard') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await dashboard());
    }
    if (path[0] === 'analytics' && path[1] === 'videos') {
      const auth = await gate('youtube_research.analytics.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await videoAnalytics({
        channelId: url.searchParams.get('channelId') || '',
        topicId: url.searchParams.get('topicId') || '',
        from: url.searchParams.get('from') || '',
        to: url.searchParams.get('to') || '',
        sort: url.searchParams.get('sort') || '',
        limit: Number(url.searchParams.get('limit') || 25),
      }));
    }
    if (path[0] === 'analytics' && path[1] === 'channels' && path[2] === 'compare') {
      const auth = await gate('youtube_research.competitors.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await compareChannels(url.searchParams.get('ids')?.split(',') || [], {
        from: url.searchParams.get('from') || '',
        to: url.searchParams.get('to') || '',
        topicId: url.searchParams.get('topicId') || '',
      }));
    }
    if (path[0] === 'ai-training') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json({ rows: await listYoutubeTraining() });
    }
    if (path[0] === 'platforms' && path[1] === 'catalog') {
      const auth = await gate('youtube_research.settings.manage');
      if ('error' in auth && auth.error) return auth.error;
      const configured = await listCatalogPlatforms();
      const configuredCodes = new Set(configured.map((row) => row.code));
      return NextResponse.json({
        rows: PREDEFINED_PLATFORMS.map((row) => ({
          ...row,
          configured: configuredCodes.has(row.code),
        })),
      });
    }
    if (path[0] === 'platforms') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      const url = new URL(request.url);
      const manage = auth.permissions.includes('youtube_research.settings.manage');
      const enabledOnly = url.searchParams.get('enabled') === '1' || url.searchParams.get('enabledOnly') === '1';
      const selectableOnly = url.searchParams.get('selectable') === '1' || url.searchParams.get('selectableOnly') === '1';
      if (!manage && !enabledOnly && !selectableOnly) {
        return NextResponse.json({ rows: await listCatalogPlatforms({ enabledOnly: true }) });
      }
      return NextResponse.json({
        rows: await listCatalogPlatforms({
          enabledOnly: manage ? enabledOnly : true,
          selectableOnly,
        }),
      });
    }
    if (path[0] === 'settings') {
      const auth = await gate('youtube_research.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await getSettings(auth.permissions.includes('youtube_research.settings.manage')));
    }
    if (path[0] === 'access') {
      const auth = await gate('youtube_research.settings.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await listAccess());
    }
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(request: Request, context: { params: Promise<{ path?: string[] }> }) {
  const path = (await context.params).path || [];
  return enterPartnerScope(() => handlePost(request, context, path), path);
}

async function handlePost(request: Request, context: { params: Promise<{ path?: string[] }> }, preloadedPath?: string[]) {
  try {
    const path = preloadedPath || (await context.params).path || [];
    const body = await readBody(request);
    await protectPartnerScope('POST', path, body);
    if (path[0] === 'ai-training' && (request.headers.get('content-type') || '').includes('multipart/form-data')) {
      const auth = await gate('youtube_research.hookooh.knowledge');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await importYoutubeTrainingFile(await request.formData(), auth.user.id));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'channels' && path[4] === 'primary') {
      const auth = await gate('youtube_research.channels.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await setPrimaryChannel(path[1], path[3], auth.user.id));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'channels') {
      const auth = await gate('youtube_research.channels.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await addProjectChannel(path[1], String(body.input || ''), body.relationship, auth.user.id, body.page, body.platform));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'analysis' && path[3] === 'summarize') {
      const auth = await gate('youtube_research.analytics.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await summarizeProjectAnalysis(path[1], body));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'analysis' && path[3] === 'video') {
      const auth = await gate('youtube_research.analytics.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await summarizeAnalysisVideo(path[1], String(body.videoId || body.video_id || ''), body.mode, body));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'ai-analyses' && path[3] && path[4] === 'insights') {
      const auth = await gate('youtube_research.analytics.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await generateAiInsights(path[1], path[3], body, auth.user.id));
    }
    if (path[0] === 'ai-training') {
      const auth = await gate('youtube_research.hookooh.knowledge');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await saveYoutubeTraining(body, auth.user.id));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'ai-analyses') {
      const auth = await gate('youtube_research.analytics.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await createAiAnalysis(path[1], body, auth.user.id));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'research-reports' && path[3] && path[4] === 'archive') {
      const auth = await gate('youtube_research.reports.export');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await archiveResearchReport(path[1], path[3], auth.user.id));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'research-reports') {
      const auth = await gate('youtube_research.analytics.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await createResearchReport(path[1], body, auth.user.id));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'duplicate') {
      const auth = await gate('youtube_research.channels.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await duplicateProject(path[1], auth.user.id));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'import') {
      const auth = await gate('youtube_research.videos.import');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await importProject(path[1], body, auth.user.id));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'videos' && path[3] === 'urls') {
      const auth = await gate('youtube_research.videos.import');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await importProjectVideosFromUrls(path[1], body, auth.user.id));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'topics') {
      const auth = await gate('youtube_research.research.edit');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await saveProjectTopic(path[1], body, auth.user.id));
    }
    if (path[0] === 'platforms') {
      const auth = await gate('youtube_research.settings.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await createCatalogPlatform(body));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'research-sessions') {
      const auth = await gate('youtube_research.channels.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await createResearchSession(path[1], body, auth.user.id));
    }
    if (path[0] === 'research-sessions' && path[1] && path[2] === 'channels') {
      const auth = await gate('youtube_research.channels.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await addSessionChannel(path[1], String(body.input || ''), auth.user.id, body.page, body.platform));
    }
    if (path[0] === 'research-sessions' && path[1] && path[2] === 'import') {
      const auth = await gate('youtube_research.videos.import');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await importSession(path[1], body, auth.user.id));
    }
    if (path[0] === 'projects') {
      const auth = await gate('youtube_research.channels.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await createProject(body, auth.user.id));
    }
    if (path[0] === 'channels' && path[1] === 'resolve') {
      const auth = await gate('youtube_research.channels.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await resolveChannel(String(body.input || ''), body.platform));
    }
    if (path[0] === 'channels' && path[2] === 'refresh') {
      const auth = await gate('youtube_research.channels.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await refreshChannel(path[1], auth.user.id));
    }
    if (path[0] === 'channels') {
      const auth = await gate('youtube_research.channels.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await saveChannel(String(body.input || ''), body.classification, body.research_notes ?? body.researchNotes, auth.user.id, body.platform));
    }
    if (path[0] === 'imports' && path[1] === 'preview') {
      const auth = await gate('youtube_research.videos.import');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await previewImport(body));
    }
    if (path[0] === 'imports' && path[2] === 'retry') {
      const auth = await gate('youtube_research.videos.import');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await retryImport(path[1], auth.user.id));
    }
    if (path[0] === 'imports') {
      const auth = await gate('youtube_research.videos.import');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await startImport(body, auth.user.id));
    }
    if (path[0] === 'videos' && path[1] === 'refresh') {
      const auth = await gate('youtube_research.videos.refresh');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await refreshVideos(body.ids, auth.user.id));
    }
    if (path[0] === 'topics') {
      const auth = await gate('youtube_research.research.edit');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await saveTopic(body, auth.user.id));
    }
    if (path[0] === 'reports' && path[1] === 'export') {
      const auth = await gate('youtube_research.reports.export');
      if ('error' in auth && auth.error) return auth.error;
      const file = await exportResearch({
        type: String(body.type || 'videos'),
        format: String(body.format || 'xlsx'),
        channelId: String(body.channel_id || body.channelId || ''),
        channelIds: Array.isArray(body.channel_ids) ? body.channel_ids.map(String) : String(body.channelIds || '').split(',').filter(Boolean),
        topicId: String(body.topic_id || body.topicId || ''),
        from: String(body.from || ''),
        to: String(body.to || ''),
        projectId: String(body.project_id || body.projectId || ''),
        tag: String(body.tag || ''),
        q: String(body.q || ''),
        categoryId: String(body.category_id || body.categoryId || ''),
        content: String(body.content || ''),
        placement: String(body.placement || ''),
        videoIds: Array.isArray(body.video_ids) ? body.video_ids.map(String) : String(body.videoIds || '').split(',').filter(Boolean),
        projectName: String(body.project_name || body.projectName || ''),
      });
      return fileResponse(file.body, file.filename, file.mime);
    }
    if (path[0] === 'settings' && path[1] === 'test-connection') {
      const auth = await gate('youtube_research.settings.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await testConnection(auth.user.id));
    }
    if (path[0] === 'settings' && path[1] === 'test-meta') {
      const auth = await gate('youtube_research.settings.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await testMetaConnection(auth.user.id));
    }
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  } catch (err) {
    return fail(err);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ path?: string[] }> }) {
  const path = (await context.params).path || [];
  return enterPartnerScope(() => handlePatch(request, context, path), path);
}

async function handlePatch(request: Request, context: { params: Promise<{ path?: string[] }> }, preloadedPath?: string[]) {
  try {
    const path = preloadedPath || (await context.params).path || [];
    const body = await readBody(request);
    await protectPartnerScope('PATCH', path, body);
    if (path[0] === 'projects' && path[1] && path[2] === 'ai-actions' && path[3]) {
      const auth = await gate('youtube_research.research.edit');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await updateAiAction(path[1], path[3], body, auth.user.id));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'videos' && path[4] === 'research') {
      const auth = await gate('youtube_research.research.edit');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await saveProjectResearch(path[1], path[3], body, auth.user.id));
    }
    if (path[0] === 'projects' && path[1] && !path[2]) {
      const auth = await gate('youtube_research.channels.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await updateProject(path[1], body, auth.user.id));
    }
    if (path[0] === 'channels' && path[1]) {
      const auth = await gate('youtube_research.channels.manage');
      if ('error' in auth && auth.error) return auth.error;
      const patch = currentYoutubePartnerId() ? { ...body, status: undefined } : body;
      return NextResponse.json(await updateChannel(path[1], patch, auth.user.id));
    }
    if (path[0] === 'videos' && path[1] && path[2] === 'research') {
      const auth = await gate('youtube_research.research.edit');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await updateResearch(path[1], body, auth.user.id));
    }
    if (path[0] === 'topics' && path[1]) {
      const auth = await gate('youtube_research.research.edit');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await saveTopic(body, auth.user.id, path[1]));
    }
    if (path[0] === 'platforms' && path[1]) {
      const auth = await gate('youtube_research.settings.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await updateCatalogPlatform(path[1], body));
    }
    if (path[0] === 'research-sessions' && path[1] && !path[2]) {
      const auth = await gate('youtube_research.channels.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await updateResearchSession(path[1], body));
    }
    if (path[0] === 'settings') {
      const auth = await gate('youtube_research.settings.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await updateSettings(body, auth.user.id));
    }
    if (path[0] === 'access') {
      const auth = await gate('youtube_research.settings.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await setAccess(String(body.user_id || body.userId || ''), body.permissions, auth.user.id));
    }
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  } catch (err) {
    return fail(err);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ path?: string[] }> }) {
  const path = (await context.params).path || [];
  return enterPartnerScope(() => handleDelete(context, path), path);
}

async function handleDelete(context: { params: Promise<{ path?: string[] }> }, preloadedPath?: string[]) {
  try {
    const path = preloadedPath || (await context.params).path || [];
    await protectPartnerScope('DELETE', path);
    if (path[0] === 'platforms' && path[1]) {
      const auth = await gate('youtube_research.settings.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await deleteCatalogPlatform(path[1]));
    }
    if (path[0] === 'research-sessions' && path[1] && path[2] === 'channels' && path[3]) {
      const auth = await gate('youtube_research.channels.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await removeSessionChannel(path[1], path[3]));
    }
    if (path[0] === 'ai-training' && path[1]) {
      const auth = await gate('youtube_research.hookooh.knowledge');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await deleteYoutubeTraining(path[1]));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'ai-analyses' && path[3]) {
      const auth = await gate('youtube_research.analytics.view');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await deleteAiAnalysis(path[1], path[3], auth.user.id));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'research-reports' && path[3]) {
      const auth = await gate('youtube_research.reports.export');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await deleteResearchReport(path[1], path[3], auth.user.id));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'channels' && path[3]) {
      const auth = await gate('youtube_research.channels.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await removeProjectChannel(path[1], path[3], auth.user.id));
    }
    if (path[0] === 'projects' && path[1] && path[2] === 'topics' && path[3]) {
      const auth = await gate('youtube_research.research.edit');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await archiveProjectTopic(path[1], path[3]));
    }
    if (path[0] === 'projects' && path[1]) {
      const auth = await gate('youtube_research.channels.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await archiveProject(path[1], auth.user.id));
    }
    if (path[0] === 'channels' && path[1]) {
      const auth = await gate('youtube_research.channels.manage');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await removeChannel(path[1], auth.user.id));
    }
    if (path[0] === 'topics' && path[1]) {
      const auth = await gate('youtube_research.research.edit');
      if ('error' in auth && auth.error) return auth.error;
      return NextResponse.json(await archiveTopic(path[1], auth.user.id));
    }
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  } catch (err) {
    return fail(err);
  }
}
