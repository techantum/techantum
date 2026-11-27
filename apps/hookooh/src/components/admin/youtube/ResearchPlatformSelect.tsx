'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import AdminAlert from '@/components/admin/AdminAlert';
import PageLoader from '@/components/admin/youtube/PageLoader';
import { rememberProject, yt } from '@/components/admin/youtube/YoutubeFrame';
import { partnerBtnPrimary } from '@/components/partner/PartnerUi';
import { PlatformLogo } from '@/components/marketing/BrandIcons';
import Icon from '@/components/ui/AppIcon';
import { PLATFORM_COPY, RESEARCH_PLATFORMS, asPlatform, researchOpenHref, type ResearchPlatform } from '@/lib/research/platforms';

const PRIMARY_PLATFORMS: ResearchPlatform[] = ['youtube', 'facebook', 'instagram'];

export default function ResearchPlatformSelect({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [project, setProject] = useState<{ id: string; name: string; project_code?: string | null; platform?: string } | null>(null);
  const [platform, setPlatform] = useState<ResearchPlatform>('youtube');
  const [moreOpen, setMoreOpen] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const body = await yt(`projects/${projectId}`);
        if (cancelled) return;
        setProject({
          id: body.id,
          name: body.name,
          project_code: body.project_code,
          platform: body.platform,
        });
        setPlatform(asPlatform(body.platform || 'youtube'));
        rememberProject(projectId);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load project');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [projectId]);

  const continueToResearch = async () => {
    if (!project) return;
    setBusy(true);
    setError('');
    try {
      rememberProject(project.id);
      await yt(`projects/${project.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ platform }),
      }).catch(() => undefined);
      router.push(researchOpenHref(platform));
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

  const extraPlatforms = RESEARCH_PLATFORMS.filter((id) => !PRIMARY_PLATFORMS.includes(id));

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
              <Link href={`/projects/${project.id}`} className="font-medium text-violet-700 hover:text-violet-900">{project.name}</Link>
              {' › Research'}
            </p>
            <h1 className="mt-2 font-bricolage text-3xl font-bold tracking-tight text-slate-900">Research</h1>
            <p className="mt-1 text-sm text-slate-500">
              Project: {project.name}{project.project_code ? ` (${project.project_code})` : ''}
            </p>
          </div>
          <Link
            href={`/projects/${project.id}/research/reports`}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <Icon name="DocumentTextIcon" size={16} />
            View Reports
          </Link>
        </div>
      </div>

      {error ? <AdminAlert variant="error">{error}</AdminAlert> : null}

      <section className="relative overflow-hidden rounded-[28px] border border-slate-100 bg-white px-6 py-10 text-center shadow-sm sm:px-10">
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-violet-50/90 to-transparent" />
        <div className="relative">
          <h2 className="font-bricolage text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Choose a Platform to Research</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-500">
            Analyse content, trends, competitors and audience insights from your preferred platform.
          </p>

          <div className="mx-auto mt-8 grid max-w-3xl gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {PRIMARY_PLATFORMS.map((id) => {
              const active = platform === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => { setPlatform(id); setMoreOpen(false); }}
                  className={`relative rounded-2xl border px-4 py-5 text-left transition ${
                    active
                      ? 'border-violet-400 bg-violet-50/80 ring-2 ring-violet-200'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <span className={`absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full border ${active ? 'border-violet-600' : 'border-slate-300'}`}>
                    {active ? <span className="h-2.5 w-2.5 rounded-full bg-violet-600" /> : null}
                  </span>
                  <PlatformLogo platform={id} className="h-10 w-10" />
                  <p className="mt-4 text-sm font-semibold text-slate-900">{PLATFORM_COPY[id].label}</p>
                </button>
              );
            })}

            <div className="relative">
              <button
                type="button"
                onClick={() => setMoreOpen((open) => !open)}
                className={`flex h-full w-full flex-col items-start rounded-2xl border px-4 py-5 text-left transition ${
                  moreOpen || extraPlatforms.includes(platform)
                    ? 'border-violet-400 bg-violet-50/80 ring-2 ring-violet-200'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                  <Icon name="Squares2X2Icon" size={20} />
                </span>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-slate-900">
                  + More Platforms
                  <Icon name="ChevronDownIcon" size={16} className="text-slate-400" />
                </span>
              </button>
              {moreOpen ? (
                <div className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-20 overflow-hidden rounded-2xl border border-slate-200 bg-white py-1 shadow-lg">
                  {extraPlatforms.map((id) => (
                    <button
                      key={id}
                      type="button"
                      className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm hover:bg-slate-50"
                      onClick={() => { setPlatform(id); setMoreOpen(false); }}
                    >
                      <PlatformLogo platform={id} className="h-6 w-6" />
                      <span className="font-medium text-slate-800">{PLATFORM_COPY[id].label}</span>
                      {platform === id ? <Icon name="CheckIcon" size={16} className="ml-auto text-violet-600" /> : null}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            className={`${partnerBtnPrimary} relative mt-8 min-w-[12rem] rounded-full px-10`}
            disabled={busy}
            onClick={() => void continueToResearch()}
          >
            {busy ? 'Continuing…' : 'Continue →'}
          </button>
        </div>
      </section>
    </div>
  );
}
