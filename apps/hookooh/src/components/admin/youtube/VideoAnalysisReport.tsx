'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import AdminAlert from '@/components/admin/AdminAlert';
import FetchVideosOverlay from '@/components/admin/youtube/FetchVideosOverlay';
import PageLoader from '@/components/admin/youtube/PageLoader';
import VideoThumb from '@/components/admin/youtube/VideoThumb';
import { downloadResearchReport } from '@/components/admin/youtube/research-ui';
import { ProjectRequired, useProjectId, useProjectPlatform, useYoutubePageBase, yt } from '@/components/admin/youtube/YoutubeFrame';
import { partnerBtnPrimary, partnerBtnSecondary } from '@/components/partner/PartnerUi';
import { PlatformLogo } from '@/components/marketing/BrandIcons';
import Icon from '@/components/ui/AppIcon';
import { platformCopy } from '@/lib/research/platforms';
import { projectPath } from '@/lib/youtube/home-display';
import { COMPARISON_UNAVAILABLE, type GapVideo } from '@/lib/youtube/gap-cards';
import { lengthLabel } from '@/lib/youtube/parse';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'content', label: 'Content Analysis' },
  { id: 'engagement', label: 'Engagement Analysis' },
  { id: 'audience', label: 'Audience Insights' },
  { id: 'keywords', label: 'Keyword & Topics' },
  { id: 'competitor', label: 'Competitor Comparison' },
  { id: 'recommendations', label: 'Recommendations' },
] as const;

function compact(value: unknown) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  if (number >= 1_000_000) return `${(number / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (number >= 1000) return `${(number / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return number.toLocaleString('en-US');
}

function engagementRate(video: GapVideo) {
  const views = Number(video.view_count);
  const likes = Number(video.like_count || 0);
  const comments = Number(video.comment_count || 0);
  if (!Number.isFinite(views) || views <= 0) return null;
  return ((likes + comments) / views) * 100;
}

function extractKeywords(videos: GapVideo[]) {
  const stop = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'you', 'are', 'was', 'were', 'have', 'has', 'official', 'full', 'video', 'episode']);
  const counts = new Map<string, number>();
  for (const video of videos) {
    const text = `${video.title || ''} ${video.description || ''}`.toLowerCase();
    for (const raw of text.match(/[a-z0-9][a-z0-9'-]{2,}/g) || []) {
      if (stop.has(raw)) continue;
      counts.set(raw, (counts.get(raw) || 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18).map(([word, count]) => ({ word, count }));
}

function ReportView() {
  const params = useParams<{ id: string }>();
  const reportId = params?.id || '';
  const projectId = useProjectId();
  const platform = useProjectPlatform();
  const copy = platformCopy(platform);
  const base = useYoutubePageBase();
  const router = useRouter();
  const [name, setName] = useState('Video Analysis Report');
  const [projectName, setProjectName] = useState('');
  const [projectCode, setProjectCode] = useState<string | null>(null);
  const [videos, setVideos] = useState<GapVideo[]>([]);
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('overview');
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNote, setSavedNote] = useState('');

  useEffect(() => {
    if (!projectId || !reportId) return;
    let cancelled = false;
    (async () => {
      try {
        const [report, project] = await Promise.all([
          yt(`projects/${projectId}/research-reports/${reportId}`),
          yt(`projects/${projectId}`).catch(() => null),
        ]);
        let rows = (report.payload?.evidence?.videos || []) as GapVideo[];
        if (!rows.length && report.analysis_id) {
          const analysis = await yt(`projects/${projectId}/ai-analyses/${report.analysis_id}`);
          rows = (analysis.evidence?.videos || []) as GapVideo[];
        }
        if (cancelled) return;
        setName(report.name || 'Video Analysis Report');
        setVideos(rows);
        if (project) {
          setProjectName(project.name || '');
          setProjectCode(project.project_code || null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not open this report');
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => { cancelled = true; };
  }, [projectId, reportId]);

  const metrics = useMemo(() => {
    const totalViews = videos.reduce((sum, row) => sum + (Number(row.view_count) || 0), 0);
    const totalLikes = videos.reduce((sum, row) => sum + (Number(row.like_count) || 0), 0);
    const totalComments = videos.reduce((sum, row) => sum + (Number(row.comment_count) || 0), 0);
    const rates = videos.map(engagementRate).filter((value): value is number => value != null);
    const avgEngagement = rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : null;
    const durations = videos.map((row) => Number(row.duration_seconds)).filter((value) => Number.isFinite(value) && value > 0);
    const avgDuration = durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : null;
    const avgDurationLabel = avgDuration == null
      ? COMPARISON_UNAVAILABLE
      : `${Math.floor(avgDuration / 60)}:${String(Math.round(avgDuration % 60)).padStart(2, '0')}`;
    return { totalViews, totalLikes, totalComments, avgEngagement, avgDurationLabel };
  }, [videos]);

  const ranked = useMemo(
    () => [...videos].sort((a, b) => Number(b.view_count || 0) - Number(a.view_count || 0)),
    [videos],
  );

  const keywords = useMemo(() => extractKeywords(videos), [videos]);

  const insights = useMemo(() => {
    if (!ranked.length) return [];
    const top = ranked[0];
    const byEngagement = [...videos]
      .map((video) => ({ video, rate: engagementRate(video) }))
      .filter((row) => row.rate != null)
      .sort((a, b) => Number(b.rate) - Number(a.rate));
    const items = [
      top.view_count != null
        ? `${top.title || 'Top video'} has the highest public views (${compact(top.view_count)}).`
        : null,
      byEngagement[0]?.rate != null
        ? `${byEngagement[0].video.title || 'A selected video'} shows the best public engagement rate (${byEngagement[0].rate.toFixed(2)}% = (likes + comments) / views).`
        : null,
      keywords[0]
        ? `Recurring title/description terms include “${keywords.slice(0, 3).map((item) => item.word).join('”, “')}”.`
        : null,
      videos.length > 1
        ? `This report compares ${videos.length} selected ${copy.contentPlural} using publicly available metrics only.`
        : `This report covers 1 selected ${copy.content} using publicly available metrics only.`,
    ].filter(Boolean) as string[];
    return items.slice(0, 5);
  }, [ranked, videos, keywords, copy.content, copy.contentPlural]);

  const recommendations = useMemo(() => {
    const items = [
      'Lead with a specific outcome or question in the first half of the title when public top performers do so.',
      'Keep thumbnails readable at small sizes; avoid dense text that is hard to scan.',
      keywords[0] ? `Test titles that include relevant terms such as “${keywords[0].word}” when they match your topic.` : 'Reuse proven topic language from top-performing titles in your niche.',
      'Publish consistently around themes that already attract public engagement in this set.',
      'Pair strong titles with a clear first-line description that restates the viewer benefit.',
    ];
    return items.slice(0, 5);
  }, [keywords]);

  const download = async () => {
    setDownloading(true);
    setError('');
    try {
      await downloadResearchReport(projectId, reportId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not download the report');
    } finally {
      setDownloading(false);
    }
  };

  const saveNote = async () => {
    setSaving(true);
    setError('');
    try {
      // Snapshot reports are persisted on create; confirm and send user to the project reports list.
      await yt(`projects/${projectId}/research-reports/${reportId}`);
      setSavedNote('Report saved. Opening Research Reports…');
      router.push(projectPath({ id: projectId, name: projectName, project_code: projectCode }, '/research/reports'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not confirm saved report');
    } finally {
      setSaving(false);
    }
  };

  if (!ready && !error) return <PageLoader label="Loading report…" />;

  const likeShare = metrics.totalLikes + metrics.totalComments > 0
    ? Math.round((metrics.totalLikes / (metrics.totalLikes + metrics.totalComments)) * 1000) / 10
    : null;
  const commentShare = metrics.totalLikes + metrics.totalComments > 0
    ? Math.round((metrics.totalComments / (metrics.totalLikes + metrics.totalComments)) * 1000) / 10
    : null;

  return (
    <div className="space-y-5 pb-24">
      <div>
        <p className="text-sm text-slate-500">
          <Link href="/projects" className="font-medium text-violet-700">Projects</Link>
          {' › '}
          <Link href={projectPath({ id: projectId, name: projectName, project_code: projectCode })} className="font-medium text-violet-700">{projectName || 'Project'}</Link>
          {' › '}
          <Link href={researchContentPath(base)} className="font-medium text-violet-700">Research</Link>
          {' › '}
          <Link href={researchContentPath(base)} className="font-medium text-violet-700">{copy.label} Analysis</Link>
          {' › Video Analysis Report'}
        </p>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="inline-flex items-center gap-2 font-bricolage text-3xl font-bold tracking-tight text-slate-900">
              <PlatformLogo platform={platform} className="h-8 w-8" />
              Video Analysis Report
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Detailed analysis of {videos.length} selected {copy.content}{videos.length === 1 ? '' : 's'} from competitor {copy.entityPlural}.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">
            Project: {projectName || '—'}{projectCode ? ` (${projectCode})` : ''}
          </span>
        </div>
      </div>

      {error ? <AdminAlert variant="error">{error}</AdminAlert> : null}
      {savedNote ? <AdminAlert>{savedNote}</AdminAlert> : null}
      {downloading ? <FetchVideosOverlay mode="report" platform={platform} /> : null}

      <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
        <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800">
          <Icon name="PlayCircleIcon" size={16} className="text-violet-600" />
          Selected Videos ({videos.length})
        </h2>
        <div className="mt-3 flex gap-3 overflow-x-auto pb-1">
          {videos.map((video) => (
            <article key={video.id} className="min-w-[16rem] max-w-[18rem] shrink-0 rounded-2xl border border-slate-100 bg-slate-50/70 p-3">
              <div className="flex gap-3">
                <span className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-slate-200">
                  <VideoThumb youtubeId={video.youtube_video_id} src={video.thumbnail_url} className="h-full w-full object-cover" alt="" />
                  <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1 text-[10px] text-white">{lengthLabel(video) || '—'}</span>
                </span>
                <div className="min-w-0">
                  <p className="line-clamp-2 text-sm font-semibold text-slate-900">{video.title || 'Untitled'}</p>
                  <p className="mt-1 truncate text-xs text-slate-500">{video.channel_name || '—'}</p>
                  <p className="text-xs font-semibold text-slate-700">{compact(video.view_count)} views</p>
                </div>
              </div>
            </article>
          ))}
          {!videos.length ? <p className="text-sm text-slate-500">No videos were stored on this report.</p> : null}
        </div>
      </section>

      <div className="flex flex-wrap gap-1 border-b border-slate-100">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3 py-2.5 text-sm font-semibold ${tab === item.id ? 'border-b-2 border-violet-600 text-violet-700' : 'text-slate-500 hover:text-slate-800'}`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {(tab === 'overview' || tab === 'engagement') ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
          {[
            { label: 'Total Views', value: compact(metrics.totalViews) },
            { label: 'Total Likes', value: compact(metrics.totalLikes) },
            { label: 'Total Comments', value: compact(metrics.totalComments) },
            { label: 'Avg. Engagement Rate', value: metrics.avgEngagement == null ? COMPARISON_UNAVAILABLE : `${metrics.avgEngagement.toFixed(2)}%`, hint: '(likes + comments) / views' },
            { label: 'Total Watch Time', value: COMPARISON_UNAVAILABLE, hint: 'Not available for public competitor videos' },
            { label: 'Avg. Video Duration', value: metrics.avgDurationLabel },
          ].map((card) => (
            <article key={card.label} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">{card.label}</p>
              <p className="mt-2 font-bricolage text-2xl font-bold text-slate-900">{card.value}</p>
              {card.hint ? <p className="mt-1 text-[11px] text-slate-400">{card.hint}</p> : null}
            </article>
          ))}
        </div>
      ) : null}

      {tab === 'overview' || tab === 'competitor' ? (
        <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
          <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-4 py-3">
              <h2 className="font-semibold text-slate-900">Video Performance Comparison</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Video / Channel</th>
                    <th className="px-4 py-3 text-right">Views</th>
                    <th className="px-4 py-3 text-right">Likes</th>
                    <th className="px-4 py-3 text-right">Comments</th>
                    <th className="px-4 py-3 text-right">Engagement</th>
                  </tr>
                </thead>
                <tbody>
                  {ranked.map((video, index) => {
                    const rate = engagementRate(video);
                    return (
                      <tr key={video.id} className="border-t border-slate-50">
                        <td className="px-4 py-3 text-slate-400">{index + 1}</td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{video.title || 'Untitled'}</p>
                          <p className="text-xs text-slate-500">{video.channel_name || '—'}</p>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold">{compact(video.view_count)}</td>
                        <td className="px-4 py-3 text-right">{compact(video.like_count)}</td>
                        <td className="px-4 py-3 text-right">{compact(video.comment_count)}</td>
                        <td className="px-4 py-3 text-right">
                          {rate == null ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">{rate.toFixed(2)}%</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <h2 className="font-semibold text-slate-900">Views trend</h2>
            <p className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
              Historical view curves are not available for newly imported public videos. Current public view totals are shown in the comparison table.
            </p>
          </section>
        </div>
      ) : null}

      {tab === 'overview' || tab === 'engagement' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <h2 className="font-semibold text-slate-900">Engagement Breakdown</h2>
            <p className="mt-1 text-xs text-slate-400">Based on public likes and comments only. Shares and private analytics are not invented.</p>
            <div className="mt-4 flex items-center gap-6">
              <div className="relative flex h-36 w-36 items-center justify-center rounded-full border-[12px] border-violet-200" style={{ borderRightColor: '#7C3AED', borderTopColor: '#A78BFA' }}>
                <div className="text-center">
                  <p className="font-bricolage text-xl font-bold text-slate-900">{metrics.avgEngagement == null ? '—' : `${metrics.avgEngagement.toFixed(2)}%`}</p>
                  <p className="text-[10px] text-slate-400">Avg rate</p>
                </div>
              </div>
              <ul className="space-y-2 text-sm">
                <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-violet-600" /> Likes {likeShare == null ? '—' : `${likeShare}%`}</li>
                <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-violet-300" /> Comments {commentShare == null ? '—' : `${commentShare}%`}</li>
                <li className="text-xs text-slate-400">Other private interaction types: {COMPARISON_UNAVAILABLE}</li>
              </ul>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <h2 className="font-semibold text-slate-900">Audience Insights</h2>
            <p className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-sm leading-6 text-slate-500">
              Age, gender, and traffic-source demographics are not available for public competitor {copy.contentPlural}. Use engagement and topic patterns below as observations only.
            </p>
          </section>
        </div>
      ) : null}

      {tab === 'audience' ? (
        <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900">Audience Insights</h2>
          <div className="mt-4 grid gap-3 lg:grid-cols-3">
            <article className="rounded-xl border border-slate-100 bg-slate-50 p-4">
              <h3 className="text-sm font-semibold text-slate-800">Visible engagement summary</h3>
              <p className="mt-2 text-sm text-slate-600">{compact(metrics.totalLikes)} likes and {compact(metrics.totalComments)} comments across selected {copy.contentPlural}.</p>
            </article>
            <article className="rounded-xl border border-slate-100 bg-slate-50 p-4">
              <h3 className="text-sm font-semibold text-slate-800">Topic relevance</h3>
              <p className="mt-2 text-sm text-slate-600">{keywords.length ? `Common terms: ${keywords.slice(0, 6).map((item) => item.word).join(', ')}.` : 'Not enough title/description text to infer topics.'}</p>
            </article>
            <article className="rounded-xl border border-slate-100 bg-slate-50 p-4">
              <h3 className="text-sm font-semibold text-slate-800">Private demographics</h3>
              <p className="mt-2 text-sm text-slate-600">{COMPARISON_UNAVAILABLE} for competitor content without authorized analytics access.</p>
            </article>
          </div>
        </section>
      ) : null}

      {tab === 'content' ? (
        <section className="space-y-3">
          {videos.map((video) => (
            <article key={video.id} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <h3 className="font-semibold text-slate-900">{video.title || 'Untitled'}</h3>
              <p className="mt-1 text-xs text-slate-500">{video.channel_name || '—'} · {lengthLabel(video) || 'Duration unknown'}</p>
              <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-slate-400">Title</dt>
                  <dd className="mt-1 text-sm text-slate-700">{video.title || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-400">Thumbnail text / OCR</dt>
                  <dd className="mt-1 text-sm text-slate-700">{video.thumbnail_text || video.thumbnail_caption || COMPARISON_UNAVAILABLE}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-slate-400">Description</dt>
                  <dd className="mt-1 line-clamp-4 text-sm text-slate-700">{video.description || 'No public description stored.'}</dd>
                </div>
              </dl>
            </article>
          ))}
        </section>
      ) : null}

      {tab === 'keywords' || tab === 'overview' ? (
        <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <h2 className="font-semibold text-slate-900">Top Topics / Keywords</h2>
          <p className="mt-1 text-xs text-slate-400">Extracted from selected titles and descriptions only.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {keywords.map((item) => (
              <span key={item.word} className="rounded-full bg-violet-50 px-3 py-1.5 text-sm font-semibold text-violet-700">
                {item.word}
              </span>
            ))}
            {!keywords.length ? <p className="text-sm text-slate-500">Not enough text to extract keywords.</p> : null}
          </div>
        </section>
      ) : null}

      {tab === 'overview' || tab === 'recommendations' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="overflow-hidden rounded-2xl border border-violet-100 bg-white shadow-sm">
            <div className="bg-violet-50 px-4 py-3">
              <h2 className="font-semibold text-violet-900">Key Insights</h2>
            </div>
            <ul className="space-y-3 p-4">
              {insights.map((item) => (
                <li key={item} className="flex gap-2 text-sm text-slate-700">
                  <Icon name="CheckCircleIcon" size={18} className="mt-0.5 shrink-0 text-emerald-500" />
                  <span>{item}</span>
                </li>
              ))}
              {!insights.length ? <li className="text-sm text-slate-500">Select videos with public metrics to generate insights.</li> : null}
            </ul>
          </section>
          <section className="overflow-hidden rounded-2xl border border-violet-100 bg-white shadow-sm">
            <div className="bg-violet-50 px-4 py-3">
              <h2 className="font-semibold text-violet-900">Recommendations for Your Content</h2>
            </div>
            <ul className="space-y-3 p-4">
              {recommendations.map((item) => (
                <li key={item} className="flex gap-2 text-sm text-slate-700">
                  <Icon name="LightBulbIcon" size={18} className="mt-0.5 shrink-0 text-violet-500" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : null}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-end gap-2">
          <button type="button" className={partnerBtnSecondary} onClick={() => router.push(researchContentPath(base))}>
            Cancel
          </button>
          <button type="button" className={partnerBtnSecondary} disabled={saving} onClick={() => void saveNote()}>
            <Icon name="BookmarkIcon" size={16} /> Save Report
          </button>
          <button type="button" className={partnerBtnPrimary} disabled={downloading} onClick={() => void download()}>
            <Icon name="ArrowDownTrayIcon" size={16} /> Download Report
          </button>
        </div>
      </div>
    </div>
  );
}

function researchContentPath(base: string) {
  if (base.includes('facebook') || base.includes('instagram') || base.includes('linkedin')) return `${base}/posts`;
  return `${base}/videos`;
}

export default function VideoAnalysisReport() {
  return (
    <ProjectRequired>
      <ReportView />
    </ProjectRequired>
  );
}
