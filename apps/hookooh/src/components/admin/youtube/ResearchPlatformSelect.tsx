'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import AdminAlert from '@/components/admin/AdminAlert';
import PageLoader from '@/components/admin/youtube/PageLoader';
import { rememberProject, yt } from '@/components/admin/youtube/YoutubeFrame';
import { useResearchPlatforms } from '@/components/admin/youtube/useResearchPlatforms';
import { partnerBtnPrimary } from '@/components/partner/PartnerUi';
import { PlatformLogo } from '@/components/marketing/BrandIcons';
import Icon from '@/components/ui/AppIcon';
import { asPlatform, researchOpenHref, type ResearchPlatform } from '@/lib/research/platforms';
import { projectPath } from '@/lib/youtube/home-display';

export default function ResearchPlatformSelect({ projectId }: { projectId: string }) {
  const router = useRouter();
  const { platforms } = useResearchPlatforms({ selectableOnly: true });
  const [project, setProject] = useState<{ id: string; name: string; project_code?: string | null; platform?: string } | null>(null);
  const [reportCounts, setReportCounts] = useState<Record<string, number>>({});
  const [platform, setPlatform] = useState<ResearchPlatform>('youtube');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const body = await yt(`projects/${projectId}?lite=1`);
        if (cancelled) return;
        setProject({
          id: body.id,
          name: body.name,
          project_code: body.project_code,
          platform: body.platform,
        });
        setPlatform(asPlatform(body.platform || 'youtube'));
        rememberProject(body.id);
        setLoading(false);
        yt(`projects/${projectId}/research-reports`)
          .then((reports) => {
            if (cancelled) return;
            const rows = Array.isArray(reports) ? reports : reports.rows || [];
            const counts: Record<string, number> = {};
            for (const row of rows) {
              const code = asPlatform(row.platform || body.platform || 'youtube');
              counts[code] = (counts[code] || 0) + 1;
            }
            setReportCounts(counts);
          })
          .catch(() => undefined);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load project');
          setLoading(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [projectId]);

  useEffect(() => {
    if (!platforms.length) return;
    if (!platforms.some((row) => row.code === platform)) {
      setPlatform(asPlatform(platforms[0].code));
    }
  }, [platforms, platform]);

  const cards = useMemo(() => platforms.filter((row) => row.selectable || row.enabled), [platforms]);

  const continueToResearch = async (nextPlatform?: ResearchPlatform) => {
    if (!project) return;
    const selected = nextPlatform || platform;
    const card = cards.find((row) => row.code === selected);
    if (!card?.selectable) {
      setError(`${card?.name || selected} research is not available yet.`);
      return;
    }
    setBusy(true);
    setError('');
    try {
      rememberProject(project.id);
      await yt(`projects/${project.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ platform: selected }),
      }).catch(() => undefined);
      const session = await yt(`projects/${project.id}/research-sessions`, {
        method: 'POST',
        body: JSON.stringify({ platform: selected }),
      });
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem('hookooh_research_session', String(session.id));
      }
      router.push(researchOpenHref(selected, `session=${encodeURIComponent(session.id)}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not continue');
      setBusy(false);
    }
  };

  if (loading) return <PageLoader label="Loading research…" />;
  if (!project) {
    return (
      <div className="space-y-4">
        {error ? <AdminAlert variant="error">{error}</AdminAlert> : <AdminAlert variant="error">Project not found.</AdminAlert>}
        <Link href="/projects" className="text-sm font-semibold text-violet-700">← Back to projects</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-slate-500">
              <Link href="/projects" className="inline-flex items-center gap-1 font-medium text-violet-700 hover:text-violet-900">
                <Icon name="ArrowLeftIcon" size={14} /> Projects
              </Link>
              {' › '}
              <Link href={projectPath(project)} className="font-medium text-violet-700 hover:text-violet-900">{project.name}</Link>
              {' › Research'}
            </p>
            <h1 className="mt-2 font-bricolage text-3xl font-bold tracking-tight text-slate-900">Select a Platform to Research</h1>
            <p className="mt-1 text-sm text-slate-500">
              Project: {project.name}{project.project_code ? ` (${project.project_code})` : ''}
            </p>
          </div>
          <Link
            href={projectPath(project, '/research/reports')}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <Icon name="DocumentTextIcon" size={16} />
            View Reports
          </Link>
        </div>
      </div>

      {error ? <AdminAlert variant="error">{error}</AdminAlert> : null}

      <section className="relative overflow-hidden rounded-[28px] border border-slate-100 bg-white px-6 py-10 shadow-sm sm:px-10">
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-violet-50/90 to-transparent" />
        <div className="relative">
          <h2 className="text-center font-bricolage text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Choose a Platform to Research</h2>
          <p className="mx-auto mt-2 max-w-xl text-center text-sm text-slate-500">
            Analyse content, trends, competitors and audience insights. The project stays multi-platform — this only sets the current research session.
          </p>

          <div className="mx-auto mt-8 grid max-w-3xl gap-3 sm:grid-cols-2">
            {cards.map((row) => {
              const id = asPlatform(row.code);
              const active = platform === id;
              const disabled = !row.selectable;
              return (
                <button
                  key={row.id}
                  type="button"
                  disabled={disabled || busy}
                  onClick={() => setPlatform(id)}
                  onDoubleClick={() => void continueToResearch(id)}
                  className={`relative rounded-2xl border px-4 py-5 text-left transition ${
                    disabled
                      ? 'cursor-not-allowed border-slate-100 bg-slate-50 opacity-70'
                      : active
                        ? 'border-violet-400 bg-violet-50/80 ring-2 ring-violet-200'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <span className={`absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full border ${active && !disabled ? 'border-violet-600' : 'border-slate-300'}`}>
                    {active && !disabled ? <span className="h-2.5 w-2.5 rounded-full bg-violet-600" /> : null}
                  </span>
                  <PlatformLogo platform={id} className="h-10 w-10" />
                  <p className="mt-4 text-sm font-semibold text-slate-900">{row.name}</p>
                  <p className="mt-1 text-xs leading-5 text-slate-500">{row.description || `Research ${row.name} competitors and content.`}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                    {reportCounts[id] ? (
                      <span className="rounded-full bg-violet-50 px-2 py-0.5 text-violet-700">{reportCounts[id]} report{reportCounts[id] === 1 ? '' : 's'}</span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-500">No reports yet</span>
                    )}
                    {disabled ? (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-700">
                        {row.integration_status === 'operational' ? 'Not ready' : row.integration_status.replace(/_/g, ' ')}
                      </span>
                    ) : (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">Ready</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {!cards.length ? (
            <p className="mt-8 text-center text-sm text-slate-500">No research platforms are enabled. Ask a Super Admin to enable platforms in Settings.</p>
          ) : (
            <div className="mt-8 flex justify-center">
              <button
                type="button"
                className={`${partnerBtnPrimary} min-w-[12rem] rounded-full px-10`}
                disabled={busy || !cards.some((row) => row.code === platform && row.selectable)}
                onClick={() => void continueToResearch()}
              >
                {busy ? 'Continuing…' : 'Continue →'}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
