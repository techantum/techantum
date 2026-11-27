'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import AdminAlert from '@/components/admin/AdminAlert';
import { rememberProject, yt, metric } from '@/components/admin/youtube/YoutubeFrame';
import { partnerBtnPrimary, partnerBtnSecondary, partnerInput } from '@/components/partner/PartnerUi';
import Icon from '@/components/ui/AppIcon';
import FieldHint from '@/components/ui/FieldHint';
import PageHeader from '@/components/ui/PageHeader';
import NavIcon from '@/components/ui/NavIcon';
import { useProcess } from '@/components/ui/ProcessOverlay';
import SafeImage from '@/components/ui/SafeImage';
import { enterPlaceholder, nameError, requiredMessage } from '@/lib/forms/rules';
import { PlatformLogo } from '@/components/marketing/BrandIcons';
import { PLATFORM_COPY, RESEARCH_PLATFORMS, asPlatform, platformCopy, researchOpenHref, type ResearchPlatform } from '@/lib/research/platforms';
import PageSearchField, { pageInputFor } from '@/components/admin/youtube/PageSearchField';

type ChannelHit = {
  youtubeChannelId: string;
  channelName?: string | null;
  channelHandle?: string | null;
  channelUrl?: string | null;
  thumbnailUrl?: string | null;
  subscriberCount?: number | null;
  manual?: boolean;
};

const INDUSTRIES = [
  'Advertising',
  'Beauty',
  'Education',
  'Entertainment',
  'Finance',
  'Fitness',
  'Food',
  'Food & Beverage',
  'Gaming',
  'Health',
  'Healthcare',
  'IT / Telecom',
  'Marketing',
  'Music',
  'News',
  'Real Estate',
  'Technology',
  'Travel',
  'Other',
];

function FieldIcon({ name, itemKey, delay = 0 }: { name: string; itemKey: string; delay?: number }) {
  return <NavIcon name={name} itemKey={itemKey} delay={delay} className="h-9 w-9 rounded-xl" size={16} />;
}

function CreateHero({ platform }: { platform: ResearchPlatform }) {
  const copy = PLATFORM_COPY[platform];
  return (
    <aside className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#F4ECFF] via-[#EEF2FF] to-[#E8F8FF] p-8 shadow-sm lg:min-h-[640px]">
      <div
        className="pointer-events-none absolute inset-0 opacity-80"
        style={{
          background: 'linear-gradient(120deg, rgba(124,58,237,.12), rgba(14,165,233,.1), rgba(244,63,94,.08), rgba(124,58,237,.12))',
          backgroundSize: '220% 220%',
          animation: 'create-shimmer 8s ease-in-out infinite alternate',
        }}
      />
      <div className="relative">
        <span
          className="inline-flex items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold text-rose-600 shadow-sm"
          style={{ animation: 'create-float 3s ease-in-out infinite' }}
        >
          <PlatformLogo platform={platform} className="h-5 w-5" />
          {copy.label} Research
        </span>
        <h2 className="mt-5 font-bricolage text-3xl font-bold tracking-tight text-slate-900">Turn {copy.label} insights into real opportunities</h2>
        <p className="mt-3 max-w-md text-sm leading-6 text-slate-500">
          Analyse {copy.entityPlural}, compare {copy.contentPlural}, discover what works and get actionable insights for your business.
        </p>
      </div>

      <div className="relative mx-auto mt-10 max-w-md">
        <div className="absolute -left-4 top-8 h-24 w-24 rounded-full bg-violet-300/40 blur-2xl" style={{ animation: 'create-glow 3.4s ease-in-out infinite' }} />
        <div className="absolute -right-6 bottom-10 h-28 w-28 rounded-full bg-sky-300/40 blur-2xl" style={{ animation: 'create-glow 4s ease-in-out .4s infinite' }} />

        <div className="relative rounded-[28px] border border-white/80 bg-white/80 p-4 shadow-xl backdrop-blur">
          <div className="flex items-center gap-1.5 px-1 pb-3">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          </div>
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-100 to-indigo-50 p-6">
            <div className="mx-auto flex h-24 w-36 items-center justify-center rounded-2xl bg-white shadow-md">
              <span className="flex h-14 w-14 items-center justify-center" style={{ animation: 'create-glow 2.4s ease-in-out infinite' }}>
                <PlatformLogo platform={platform} className="h-14 w-14" />
              </span>
            </div>
            <div className="mt-6 flex h-16 items-end justify-center gap-2">
              {[40, 70, 55, 92, 48, 78].map((height, index) => (
                <span
                  key={height}
                  className="w-3 origin-bottom rounded-full bg-gradient-to-t from-violet-500 to-sky-400"
                  style={{ height: `${height}%`, animation: `create-bar 2.2s ease-in-out ${index * 160}ms infinite` }}
                />
              ))}
            </div>
          </div>
        </div>

        <span className="absolute -left-2 top-16 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-rose-500 shadow-lg" style={{ animation: 'create-float-tilt 3.2s ease-in-out infinite' }}>
          <Icon name="PlayCircleIcon" size={22} />
        </span>
        <span className="absolute -right-3 top-6 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-emerald-500 shadow-lg" style={{ animation: 'create-float 2.8s ease-in-out .2s infinite' }}>
          <Icon name="ChartBarIcon" size={22} />
        </span>
        <span className="absolute right-4 bottom-24 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-amber-500 shadow-lg" style={{ animation: 'create-float 3.6s ease-in-out .5s infinite' }}>
          <Icon name="LightBulbIcon" size={22} />
        </span>
      </div>

      <div className="relative mt-10 grid gap-3 sm:grid-cols-3">
        {[
          { icon: 'BoltIcon', key: 'engagement', title: 'Competitor Analysis', copy: 'Discover winning strategies' },
          { icon: 'ChartBarIcon', key: 'overview', title: 'Content Opportunities', copy: 'Find high-potential topics' },
          { icon: 'ArrowTrendingUpIcon', key: 'restore', title: 'Grow Faster', copy: 'Make data-driven decisions' },
        ].map((item, index) => (
          <div key={item.title} className="rounded-2xl bg-white/80 p-3 text-center shadow-sm">
            <span className="mx-auto mb-2 flex justify-center">
              <NavIcon name={item.icon} itemKey={item.key} delay={index * 180} className="h-9 w-9 rounded-xl" size={16} />
            </span>
            <p className="text-xs font-semibold text-slate-800">{item.title}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">{item.copy}</p>
          </div>
        ))}
      </div>
    </aside>
  );
}

export default function ProjectCreateWizard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const presetPlatform = asPlatform(searchParams.get('platform') || 'youtube');
  const fromProjectId = searchParams.get('from') || '';
  const presetName = searchParams.get('name') || '';
  const platformLocked = Boolean(fromProjectId && searchParams.get('platform'));
  const [step, setStep] = useState(1);
  const [platform, setPlatform] = useState<ResearchPlatform>(presetPlatform);
  const [existingId, setExistingId] = useState(fromProjectId);
  const [form, setForm] = useState({ name: presetName, objective: '', brand_name: '', industry: '' });
  const [channelInput, setChannelInput] = useState('');
  const [pageLink, setPageLink] = useState('');
  const [entryMode, setEntryMode] = useState<'search' | 'link'>('search');
  const [preview, setPreview] = useState<ChannelHit | null>(null);
  const [relationship, setRelationship] = useState<'own' | 'competitor'>('own');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'create' | ''>('');
  const [created, setCreated] = useState<{ id: string; name: string; channel?: string; code?: string } | null>(null);
  const creating = useRef(false);
  const overlay = useProcess();

  useEffect(() => {
    setPlatform(presetPlatform);
  }, [presetPlatform]);

  useEffect(() => {
    if (!fromProjectId) return;
    let cancelled = false;
    yt(`projects/${fromProjectId}`)
      .then((body) => {
        if (cancelled) return;
        setExistingId(body.id);
        setForm({
          name: body.name || presetName || '',
          objective: body.objective || '',
          brand_name: body.brand_name || '',
          industry: body.industry || '',
        });
        if (!searchParams.get('platform') && body.platform) setPlatform(asPlatform(body.platform));
        rememberProject(body.id);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [fromProjectId, presetName, searchParams]);

  const set = (key: string, value: string) => setForm((current) => ({ ...current, [key]: value }));

  const goChannels = () => {
    setError('');
    if (form.name.trim().length < 2) {
      setError(requiredMessage('project name'));
      return;
    }
    if (form.brand_name.trim() && nameError(form.brand_name, 'brand name')) {
      setError(nameError(form.brand_name, 'brand name'));
      return;
    }
    if (platformLocked) {
      setPreview(null);
      setChannelInput('');
      setPageLink('');
      setStep(3);
      return;
    }
    setStep(2);
  };

  const copy = platformCopy(platform);
  const stepLabels = [
    { id: 1, label: 'Project Details' },
    { id: 2, label: 'Platform' },
    { id: 3, label: copy.entity === 'page' ? 'Add page' : 'Add channel' },
  ];

  const goSource = () => {
    setError('');
    setPreview(null);
    setChannelInput('');
    setPageLink('');
    setStep(3);
  };

  const resolveLink = async () => {
    const input = pageLink.trim();
    if (!input) {
      setError(`Paste a ${copy.label} ${copy.entity} URL or handle.`);
      return;
    }
    setError('');
    try {
      const body = await yt(`channels/search?platform=${encodeURIComponent(platform)}&q=${encodeURIComponent(input)}`);
      const hit = Array.isArray(body.rows) ? body.rows[0] as ChannelHit : null;
      if (!hit) {
        setPreview({
          youtubeChannelId: input,
          channelName: input.replace(/^https?:\/\//, '').slice(0, 80),
          channelHandle: input.startsWith('@') ? input : null,
          channelUrl: input.startsWith('http') ? input : null,
          thumbnailUrl: null,
          subscriberCount: null,
          manual: true,
        });
        return;
      }
      setPreview(hit);
    } catch (err) {
      setPreview({
        youtubeChannelId: input,
        channelName: input.replace(/^https?:\/\//, '').slice(0, 80),
        channelHandle: null,
        channelUrl: input.startsWith('http') ? input : null,
        thumbnailUrl: null,
        subscriberCount: null,
        manual: true,
      });
      setError(err instanceof Error ? err.message : `Could not resolve ${copy.entity}. You can still save this reference.`);
    }
  };

  const create = async () => {
    if (creating.current || busy === 'create') return;
    creating.current = true;
    setBusy('create');
    setError('');
    try {
      await overlay.run(existingId ? 'Saving project…' : 'Creating project…', async () => {
        const saved = existingId
          ? await yt(`projects/${existingId}`, {
              method: 'PATCH',
              body: JSON.stringify({ ...form, platform }),
            })
          : await yt('projects', {
              method: 'POST',
              body: JSON.stringify({ ...form, status: 'todo', platform }),
            });
        rememberProject(saved.id);
        if (preview) {
          await yt(`projects/${saved.id}/channels`, {
            method: 'POST',
            body: JSON.stringify({
              input: pageInputFor(preview) || pageLink.trim() || channelInput.trim(),
              relationship,
              page: preview.manual ? undefined : preview,
            }),
          }).catch(() => undefined);
        }
        setCreated({
          id: saved.id,
          name: saved.name || form.name,
          channel: preview?.channelName || undefined,
          code: saved.project_code || undefined,
        });
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the project');
      creating.current = false;
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Create Research Project" backHref="/projects" backLabel="Back to projects" />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)]">
        <section className="rounded-[28px] border border-slate-100 bg-white p-6 shadow-sm sm:p-8">
          <ol className="mb-8 flex items-center gap-2">
            {stepLabels.map((item, index) => {
              const active = step === item.id;
              const done = step > item.id;
              return (
                <li key={item.id} className="flex min-w-0 flex-1 items-center gap-2">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${active || done ? 'bg-[#7C3AED] text-white' : 'bg-slate-100 text-slate-400'}`}>
                    {done ? <Icon name="CheckIcon" size={16} /> : item.id}
                  </span>
                  <span className={`truncate text-sm font-semibold ${active || done ? 'text-slate-800' : 'text-slate-400'}`}>{item.label}</span>
                  {index < stepLabels.length - 1 ? <span className={`mx-2 hidden h-px flex-1 sm:block ${done ? 'bg-violet-300' : 'bg-slate-200'}`} /> : null}
                </li>
              );
            })}
          </ol>

          {error ? <AdminAlert variant="error">{error}</AdminAlert> : null}

          {step === 1 ? (
            <div className="space-y-5">
              <div className="flex items-start gap-3">
                <FieldIcon name="BriefcaseIcon" itemKey="profile" />
                <h2 className="inline-flex items-center font-semibold text-slate-900">
                  Project Details
                  <FieldHint text="Give a clear name for your research project." />
                </h2>
              </div>

              <label className="block text-sm font-medium text-slate-700">
                Project Name <span className="text-rose-500">*</span>
                <span className="relative mt-1.5 block">
                  <Icon name="BriefcaseIcon" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input className={`${partnerInput} pl-9`} value={form.name} placeholder={enterPlaceholder('project name')} onChange={(event) => set('name', event.target.value)} />
                </span>
              </label>

              <label className="block text-sm font-medium text-slate-700">
                Industry
                <span className="relative mt-1.5 block">
                  <Icon name="BriefcaseIcon" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <select className={`${partnerInput} pl-9`} value={form.industry} onChange={(event) => set('industry', event.target.value)}>
                    <option value="">Select industry</option>
                    {INDUSTRIES.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </select>
                </span>
              </label>

              <label className="block text-sm font-medium text-slate-700">
                Research Objective
                <FieldHint text="Optional — what you want to learn from this research." />
                <textarea
                  className={`${partnerInput} mt-1.5 min-h-[6rem] resize-none`}
                  maxLength={300}
                  value={form.objective}
                  placeholder={enterPlaceholder('research objective')}
                  onChange={(event) => set('objective', event.target.value)}
                />
                <span className="mt-1 block text-right text-xs text-slate-400">{form.objective.length}/300</span>
              </label>

              <label className="block text-sm font-medium text-slate-700">
                Client / Brand Name
                <span className="relative mt-1.5 block">
                  <Icon name="BuildingOffice2Icon" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input className={`${partnerInput} pl-9`} value={form.brand_name} placeholder={enterPlaceholder('brand name')} onChange={(event) => set('brand_name', event.target.value)} />
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <Link href="/projects" className={partnerBtnSecondary}>Cancel</Link>
                <button type="button" className={partnerBtnPrimary} onClick={goChannels}>
                  {platformLocked ? 'Next: Add channel →' : 'Next: Platform →'}
                </button>
              </div>
            </div>
          ) : step === 2 ? (
            <div className="space-y-5">
              <div className="flex items-start gap-3">
                <FieldIcon name="Squares2X2Icon" itemKey="features" />
                <h2 className="inline-flex items-center font-semibold text-slate-900">
                  Platform
                  <FieldHint text="One research project is for a single platform." />
                </h2>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {RESEARCH_PLATFORMS.map((id) => {
                  const item = PLATFORM_COPY[id];
                  const active = platform === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPlatform(asPlatform(id))}
                      className={`rounded-2xl border px-4 py-4 text-left ${active ? 'border-violet-400 bg-violet-50 ring-2 ring-violet-200' : 'border-slate-200 bg-white hover:border-slate-300'}`}
                    >
                      <PlatformLogo platform={id} className="h-8 w-8" />
                      <p className="mt-3 text-sm font-semibold text-slate-900">{item.label}</p>
                      <p className="mt-1 text-xs text-slate-500">Step 3 adds {item.entity === 'page' ? 'a page' : 'a channel'}.</p>
                    </button>
                  );
                })}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" className={partnerBtnSecondary} onClick={() => { setError(''); setStep(1); }}>Back</button>
                <button type="button" className={partnerBtnPrimary} onClick={goSource}>
                  Next: {copy.entity === 'page' ? 'Add page' : 'Add channel'} →
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-start gap-3">
                <FieldIcon name="PlayCircleIcon" itemKey="youtube" />
                <h2 className="inline-flex items-center font-semibold text-slate-900">
                  Add Social Media Handles
                  <FieldHint text={`Optional — attach your own or a competitor ${copy.entity} now, or skip and add later from Research.`} />
                </h2>
              </div>

              <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  className={`rounded-full px-4 py-1.5 text-sm font-semibold ${entryMode === 'search' ? 'bg-violet-600 text-white' : 'text-slate-500'}`}
                  onClick={() => { setEntryMode('search'); setError(''); }}
                >
                  Search & Select
                </button>
                <button
                  type="button"
                  className={`rounded-full px-4 py-1.5 text-sm font-semibold ${entryMode === 'link' ? 'bg-violet-600 text-white' : 'text-slate-500'}`}
                  onClick={() => { setEntryMode('link'); setError(''); }}
                >
                  Add Page Link
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {RESEARCH_PLATFORMS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => { setPlatform(asPlatform(id)); setPreview(null); setChannelInput(''); setPageLink(''); }}
                    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${platform === id ? 'border-violet-300 bg-violet-50 text-violet-700' : 'border-slate-200 text-slate-500'}`}
                  >
                    <PlatformLogo platform={id} className="h-4 w-4" />
                    {PLATFORM_COPY[id].label}
                  </button>
                ))}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${relationship === 'own' ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-600'}`}
                  onClick={() => setRelationship('own')}
                >
                  Own account
                </button>
                <button
                  type="button"
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${relationship === 'competitor' ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-600'}`}
                  onClick={() => setRelationship('competitor')}
                >
                  Competitor
                </button>
              </div>

              {entryMode === 'search' ? (
                <label className="block text-sm font-medium text-slate-700">
                  Search {copy.entity}
                  <span className="mt-1.5 block">
                    <PageSearchField
                      platform={platform}
                      value={channelInput}
                      selected={preview}
                      onQuery={(next) => { setChannelInput(next); setPreview(null); setError(''); }}
                      onSelect={(hit) => {
                        setPreview(hit);
                        setChannelInput(hit.channelName || hit.channelHandle || hit.youtubeChannelId);
                        setError('');
                      }}
                    />
                  </span>
                </label>
              ) : (
                <label className="block text-sm font-medium text-slate-700">
                  {copy.label} {copy.entity} URL or handle
                  <span className="mt-1.5 flex gap-2">
                    <input
                      className={`${partnerInput} flex-1`}
                      value={pageLink}
                      placeholder={`https://… or @handle`}
                      onChange={(event) => { setPageLink(event.target.value); setPreview(null); }}
                    />
                    <button type="button" className={partnerBtnSecondary} onClick={() => void resolveLink()}>Resolve</button>
                  </span>
                </label>
              )}

              {preview ? (
                <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-violet-100 bg-violet-50/70 px-4 py-3">
                  {preview.thumbnailUrl ? (
                    <SafeImage
                      src={preview.thumbnailUrl}
                      alt=""
                      className="h-12 w-12 rounded-full object-cover"
                      fallback={<span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white text-sm font-semibold text-slate-500">{String(preview.channelName || 'C').slice(0, 1).toUpperCase()}</span>}
                    />
                  ) : (
                    <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white text-sm font-semibold text-slate-500">{String(preview.channelName || 'C').slice(0, 1).toUpperCase()}</span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900">{preview.channelName}</p>
                    <p className="text-sm text-slate-500">
                      {preview.channelHandle ? `@${String(preview.channelHandle).replace(/^@/, '')}` : preview.youtubeChannelId}
                      {preview.subscriberCount != null ? ` · ${metric(preview.subscriberCount)} ${copy.entity === 'page' ? 'followers' : 'subscribers'}` : ''}
                      {preview.manual ? ' · Manual reference' : ''}
                    </p>
                    <p className="mt-0.5 text-xs font-semibold uppercase tracking-wide text-violet-600">
                      {relationship === 'own' ? `Own ${copy.entity}` : 'Competitor'}
                    </p>
                  </div>
                  <button type="button" className="text-xs font-semibold text-slate-500 hover:text-rose-600" onClick={() => setPreview(null)}>Remove</button>
                </div>
              ) : (
                <p className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-sm text-slate-500">
                  Optional. You can create the project now and add {copy.entityPlural} later from the Research workspace.
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  className={partnerBtnSecondary}
                  onClick={() => { setError(''); setStep(platformLocked ? 1 : 2); }}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="inline-flex items-center justify-center rounded-full bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#6D28D9] disabled:opacity-50"
                  disabled={busy === 'create'}
                  onClick={() => void create()}
                >
                  {busy === 'create' ? 'Saving…' : 'Create →'}
                </button>
              </div>
            </div>
          )}
        </section>

        <CreateHero platform={platform} />
      </div>

      {created ? (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]" role="status">
          <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-2xl">
            <span className="mx-auto mb-4 inline-flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600" style={{ animation: 'create-glow 1.8s ease-in-out infinite' }}>
              <Icon name="CheckIcon" size={32} />
            </span>
            <h2 className="font-bricolage text-2xl font-semibold text-slate-900">Project created</h2>
            <p className="mt-2 text-sm text-slate-500">
              {created.name}{created.code ? ` (${created.code})` : ''} is ready.
              {created.channel ? ` ${created.channel} was linked.` : ` Open Research to add competitors and fetch ${copy.contentPlural}.`}
            </p>
            <button
              type="button"
              className={`${partnerBtnPrimary} mt-6`}
              onClick={() => router.push(researchOpenHref(platform))}
            >
              Open Research
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
