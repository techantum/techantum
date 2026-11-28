'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import AdminAlert from '@/components/admin/AdminAlert';
import PageLoader from '@/components/admin/youtube/PageLoader';
import { rememberProject, yt } from '@/components/admin/youtube/YoutubeFrame';
import { partnerBtnPrimary, partnerBtnSecondary } from '@/components/partner/PartnerUi';
import Icon from '@/components/ui/AppIcon';
import { PlatformLogo } from '@/components/marketing/BrandIcons';
import { PLATFORM_COPY, asPlatform, platformCopy } from '@/lib/research/platforms';
import { ProjectStatusBadge } from '@/components/admin/youtube/ProjectMarks';
import { projectPath } from '@/lib/youtube/home-display';

type Channel = {
  id: string;
  channel_name?: string;
  channel_handle?: string;
  channel_url?: string | null;
  relationship?: string;
  thumbnail_url?: string | null;
  platform?: string;
};

type ProjectDetail = {
  id: string;
  name: string;
  project_code?: string | null;
  industry?: string | null;
  objective?: string | null;
  brand_name?: string | null;
  platform?: string;
  status?: string;
  created_at?: string;
  updated_at?: string;
  channels?: Channel[];
};

type ReportRow = { id: string; title?: string; created_at?: string; status?: string };
type AnalysisRow = { id: string; name?: string; status?: string; created_at?: string };

function formatDate(value?: string) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
}

export default function ProjectDetails({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [analyses, setAnalyses] = useState<AnalysisRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const body = await yt(`projects/${projectId}`);
        if (cancelled) return;
        setProject(body);
        rememberProject(body.id);
        const [reportBody, analysisBody] = await Promise.all([
          yt(`projects/${projectId}/research-reports`).catch(() => ({ rows: [] })),
          yt(`projects/${projectId}/ai-analyses`).catch(() => ({ rows: [] })),
        ]);
        if (cancelled) return;
        setReports(Array.isArray(reportBody) ? reportBody : reportBody.rows || []);
        setAnalyses(Array.isArray(analysisBody) ? analysisBody : analysisBody.rows || []);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load project');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [projectId]);

  if (loading) return <PageLoader label="Loading project…" />;
  if (!project) {
    return (
      <div className="space-y-4">
        {error ? <AdminAlert variant="error">{error}</AdminAlert> : <AdminAlert variant="error">Project not found.</AdminAlert>}
        <Link href="/projects" className={partnerBtnSecondary}>← Back to projects</Link>
      </div>
    );
  }

  const copy = platformCopy(project.platform || 'youtube');
  const own = (project.channels || []).filter((row) => row.relationship === 'own');
  const competitors = (project.channels || []).filter((row) => row.relationship === 'competitor');
  const linkedPlatforms = [...new Set(
    (project.channels || [])
      .map((row) => asPlatform(row.platform || project.platform || 'youtube'))
  )];

  const openResearch = () => {
    rememberProject(project.id);
    router.push(projectPath(project, '/research'));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/projects" className="inline-flex items-center gap-1 text-sm font-medium text-violet-700 hover:text-violet-900">
            <Icon name="ArrowLeftIcon" size={14} /> Projects
          </Link>
          <h1 className="mt-2 font-bricolage text-3xl font-bold tracking-tight text-slate-900">{project.name}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {project.project_code || '—'} · Project details and research summary
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={projectPath(project, '/edit')} className={partnerBtnSecondary}>Edit</Link>
          <button type="button" className={partnerBtnPrimary} onClick={openResearch}>
            <span className="inline-flex items-center gap-2">
              <Icon name="MagnifyingGlassIcon" size={16} />
              Research
            </span>
          </button>
        </div>
      </div>

      {error ? <AdminAlert variant="error">{error}</AdminAlert> : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm lg:col-span-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">Overview</h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-slate-400">Project ID</dt>
              <dd className="mt-1 font-semibold text-slate-900">{project.project_code || project.id.slice(0, 8)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Status</dt>
              <dd className="mt-1"><ProjectStatusBadge status={project.status || 'todo'} /></dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Platforms</dt>
              <dd className="mt-1">
                {linkedPlatforms.length ? (
                  <span className="inline-flex flex-wrap items-center gap-2">
                    {linkedPlatforms.map((id) => (
                      <span key={id} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800">
                        <PlatformLogo platform={id} className="h-4 w-4" />
                        {PLATFORM_COPY[id].label}
                      </span>
                    ))}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-2 font-semibold text-slate-900">
                    <PlatformLogo platform={project.platform} className="h-5 w-5" />
                    {copy.label}
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Industry</dt>
              <dd className="mt-1 font-semibold text-slate-900">{project.industry || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Client / Brand</dt>
              <dd className="mt-1 font-semibold text-slate-900">{project.brand_name || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Created</dt>
              <dd className="mt-1 font-semibold text-slate-900">{formatDate(project.created_at)}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-slate-400">Research objective</dt>
              <dd className="mt-1 text-sm leading-6 text-slate-700">{project.objective || 'No objective set.'}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">Research summary</h2>
          <ul className="mt-4 space-y-3 text-sm">
            <li className="flex justify-between"><span className="text-slate-500">Connected accounts</span><span className="font-semibold text-slate-900">{(project.channels || []).length}</span></li>
            <li className="flex justify-between"><span className="text-slate-500">Analyses</span><span className="font-semibold text-slate-900">{analyses.length}</span></li>
            <li className="flex justify-between"><span className="text-slate-500">Saved reports</span><span className="font-semibold text-slate-900">{reports.length}</span></li>
          </ul>
          <button type="button" className={`${partnerBtnPrimary} mt-5 w-full justify-center`} onClick={openResearch}>
            Open Research Workspace
          </button>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900">Connected accounts</h2>
          <div className="mt-4 space-y-3">
            {[...own, ...competitors].length ? [...own, ...competitors].map((channel) => {
              const channelPlatform = asPlatform(channel.platform || project.platform || 'youtube');
              const channelCopy = PLATFORM_COPY[channelPlatform];
              return (
                <div key={channel.id} className="flex items-center gap-3 rounded-xl border border-slate-100 px-3 py-2.5">
                  <PlatformLogo platform={channelPlatform} className="h-5 w-5 shrink-0" />
                  {channel.thumbnail_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={channel.thumbnail_url} alt="" className="h-9 w-9 rounded-full object-cover" />
                  ) : (
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-violet-50 text-xs font-bold text-violet-700">
                      {String(channel.channel_name || 'C').slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-slate-900">{channel.channel_name || 'Untitled'}</p>
                    <p className="truncate text-xs text-slate-400">
                      {channel.channel_handle
                        ? `@${String(channel.channel_handle).replace(/^@/, '')}`
                        : channel.channel_url || '—'}
                      {' · '}
                      {channel.relationship === 'own' ? `Own ${channelCopy.entity}` : 'Competitor'}
                      {' · '}
                      {channelCopy.label}
                    </p>
                  </div>
                </div>
              );
            }) : (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-sm text-slate-500">
                No accounts connected yet. Open Research to add your own social accounts and competitors.
              </p>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold text-slate-900">Recent analyses</h2>
            <button type="button" className="text-xs font-semibold text-violet-700" onClick={openResearch}>View research</button>
          </div>
          <ul className="mt-4 space-y-2">
            {analyses.slice(0, 5).map((row) => (
              <li key={row.id} className="rounded-xl border border-slate-100 px-3 py-2.5">
                <p className="text-sm font-medium text-slate-900">{row.name || 'Analysis'}</p>
                <p className="text-xs text-slate-400">{row.status || '—'} · {formatDate(row.created_at)}</p>
              </li>
            ))}
            {!analyses.length ? <li className="text-sm text-slate-500">No analyses yet.</li> : null}
          </ul>

          <h2 className="mt-6 font-semibold text-slate-900">Saved reports</h2>
          <ul className="mt-3 space-y-2">
            {reports.slice(0, 5).map((row) => (
              <li key={row.id}>
                <Link href={`/youtube/reports/${row.id}`} className="block rounded-xl border border-slate-100 px-3 py-2.5 hover:bg-slate-50">
                  <p className="text-sm font-medium text-slate-900">{row.title || 'Report'}</p>
                  <p className="text-xs text-slate-400">{formatDate(row.created_at)}</p>
                </Link>
              </li>
            ))}
            {!reports.length ? <li className="text-sm text-slate-500">No saved reports yet.</li> : null}
          </ul>
        </section>
      </div>
    </div>
  );
}
