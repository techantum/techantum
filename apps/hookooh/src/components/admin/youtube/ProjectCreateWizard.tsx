'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import AdminAlert from '@/components/admin/AdminAlert';
import { rememberProject, yt, metric } from '@/components/admin/youtube/YoutubeFrame';
import { partnerBtnPrimary, partnerBtnSecondary, partnerInput } from '@/components/partner/PartnerUi';
import Icon from '@/components/ui/AppIcon';
import FieldHint from '@/components/ui/FieldHint';
import PageHeader from '@/components/ui/PageHeader';
import NavIcon from '@/components/ui/NavIcon';
import { useProcess } from '@/components/ui/ProcessOverlay';
import SafeImage from '@/components/ui/SafeImage';
import { enterPlaceholder, requiredMessage, selectPlaceholder } from '@/lib/forms/rules';
import { PlatformLogo } from '@/components/marketing/BrandIcons';
import { PLATFORM_COPY, RESEARCH_PLATFORMS, asPlatform, platformCopy, type ResearchPlatform } from '@/lib/research/platforms';
import { projectPath } from '@/lib/youtube/home-display';
import PageSearchField, { pageInputFor } from '@/components/admin/youtube/PageSearchField';
import { useResearchPlatforms } from '@/components/admin/youtube/useResearchPlatforms';

type ChannelHit = {
  youtubeChannelId: string;
  channelName?: string | null;
  channelHandle?: string | null;
  channelUrl?: string | null;
  thumbnailUrl?: string | null;
  subscriberCount?: number | null;
  manual?: boolean;
};

type SelectedAccount = ChannelHit & {
  key: string;
  platform: ResearchPlatform;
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

function accountKey(platform: ResearchPlatform, hit: ChannelHit) {
  const id = String(hit.youtubeChannelId || hit.channelUrl || hit.channelHandle || hit.channelName || '')
    .trim()
    .toLowerCase();
  return `${platform}:${id}`;
}

function CreateHero({ platforms }: { platforms: ResearchPlatform[] }) {
  const logos = platforms.length ? platforms : [...RESEARCH_PLATFORMS];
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
          className="inline-flex items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold text-violet-700 shadow-sm"
          style={{ animation: 'create-float 3s ease-in-out infinite' }}
        >
          <span className="inline-flex -space-x-1.5">
            {logos.map((id) => (
              <PlatformLogo key={id} platform={id} className="h-4 w-4 ring-2 ring-white rounded-full" />
            ))}
          </span>
          Multi-platform Research
        </span>
        <h2 className="mt-5 font-bricolage text-3xl font-bold tracking-tight text-slate-900">
          Turn social insights into real opportunities
        </h2>
        <p className="mt-3 max-w-md text-sm leading-6 text-slate-500">
          Analyse your YouTube, Facebook, Instagram, and LinkedIn accounts in one project — discover what works and get actionable insights for your business.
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
            <div className="mx-auto flex h-24 w-36 items-center justify-center gap-2 rounded-2xl bg-white shadow-md">
              {logos.slice(0, 4).map((id) => (
                <PlatformLogo key={id} platform={id} className="h-7 w-7" />
              ))}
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
  const { platforms: catalogPlatforms, codes: enabledCodes } = useResearchPlatforms({ enabledOnly: true });
  const accountPlatforms = useMemo(
    () => catalogPlatforms.filter((row) => row.enabled && row.implemented && (row.search_capability || row.direct_link_capability)),
    [catalogPlatforms]
  );
  const [activePlatform, setActivePlatform] = useState<ResearchPlatform>(presetPlatform);
  const [form, setForm] = useState({ name: presetName, industry: '' });
  const [channelInput, setChannelInput] = useState('');
  const [pageLink, setPageLink] = useState('');
  const [entryMode, setEntryMode] = useState<'search' | 'link'>('search');
  const [preview, setPreview] = useState<ChannelHit | null>(null);
  const [selected, setSelected] = useState<SelectedAccount[]>([]);
  const [industryOpen, setIndustryOpen] = useState(false);
  const [industryQuery, setIndustryQuery] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ id: string; name: string; code?: string; count: number } | null>(null);
  const creating = useRef(false);
  const industryRef = useRef<HTMLDivElement>(null);
  const overlay = useProcess();

  useEffect(() => {
    setActivePlatform(presetPlatform);
  }, [presetPlatform]);

  useEffect(() => {
    if (!accountPlatforms.length) return;
    if (!accountPlatforms.some((row) => row.code === activePlatform)) {
      setActivePlatform(asPlatform(accountPlatforms[0].code));
    }
  }, [accountPlatforms, activePlatform]);

  useEffect(() => {
    if (!fromProjectId) return;
    let cancelled = false;
    yt(`projects/${fromProjectId}`)
      .then((body) => {
        if (cancelled) return;
        setForm({
          name: body.name || presetName || '',
          industry: body.industry || '',
        });
        rememberProject(body.id);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [fromProjectId, presetName]);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!industryRef.current?.contains(event.target as Node)) setIndustryOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const copy = platformCopy(activePlatform);
  const filteredIndustries = useMemo(() => {
    const q = industryQuery.trim().toLowerCase();
    if (!q) return INDUSTRIES;
    return INDUSTRIES.filter((item) => item.toLowerCase().includes(q));
  }, [industryQuery]);

  const selectedByPlatform = useMemo(() => {
    const groups: { platform: ResearchPlatform; rows: SelectedAccount[] }[] = [];
    for (const id of RESEARCH_PLATFORMS) {
      const rows = selected.filter((row) => row.platform === id);
      if (rows.length) groups.push({ platform: id, rows });
    }
    return groups;
  }, [selected]);

  const set = (key: 'name' | 'industry', value: string) => setForm((current) => ({ ...current, [key]: value }));

  const addAccount = (hit: ChannelHit, platform = activePlatform) => {
    const key = accountKey(platform, hit);
    if (selected.some((row) => row.key === key)) {
      setError('That account is already selected.');
      return;
    }
    setSelected((current) => [...current, { ...hit, key, platform }]);
    setPreview(null);
    setChannelInput('');
    setPageLink('');
    setError('');
  };

  const removeAccount = (key: string) => {
    setSelected((current) => current.filter((row) => row.key !== key));
  };

  const resolveLink = async () => {
    const input = pageLink.trim();
    if (!input) {
      setError(`Paste a ${copy.label} ${copy.entity} URL or handle.`);
      return;
    }
    setError('');
    try {
      const body = await yt(`channels/search?platform=${encodeURIComponent(activePlatform)}&q=${encodeURIComponent(input)}`);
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
    if (creating.current || busy) return;
    setError('');
    if (form.name.trim().length < 2) {
      setError(requiredMessage('project name'));
      return;
    }
    if (!form.industry.trim()) {
      setError(requiredMessage('industry'));
      return;
    }
    if (!selected.length) {
      setError('Add at least one of your social media accounts.');
      return;
    }

    creating.current = true;
    setBusy(true);
    try {
      await overlay.run('Creating project…', async () => {
        const saved = await yt('projects', {
          method: 'POST',
          body: JSON.stringify({
            name: form.name.trim(),
            industry: form.industry.trim(),
            status: 'todo',
            platform: selected[0].platform,
            accounts: selected.map((row) => ({
              input: pageInputFor(row) || row.youtubeChannelId,
              platform: row.platform,
              relationship: 'own',
              page: row.manual
                ? undefined
                : {
                    youtubeChannelId: row.youtubeChannelId,
                    channelName: row.channelName,
                    channelHandle: row.channelHandle,
                    channelUrl: row.channelUrl,
                    thumbnailUrl: row.thumbnailUrl,
                    subscriberCount: row.subscriberCount,
                    platform: row.platform,
                  },
            })),
          }),
        });
        rememberProject(saved.id);
        setCreated({
          id: saved.id,
          name: saved.name || form.name,
          code: saved.project_code || undefined,
          count: selected.length,
        });
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the project');
      creating.current = false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Create Research Project" backHref="/projects" backLabel="Back to projects" />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)]">
        <section className="rounded-[28px] border border-slate-100 bg-white p-6 shadow-sm sm:p-8">
          {error ? <div className="mb-5"><AdminAlert variant="error">{error}</AdminAlert></div> : null}

          <div className="space-y-8">
            <div className="space-y-5">
              <div className="flex items-start gap-3">
                <FieldIcon name="BriefcaseIcon" itemKey="profile" />
                <h2 className="inline-flex items-center font-semibold text-slate-900">
                  Project Details
                  <FieldHint text="Name the project and choose the industry it belongs to." />
                </h2>
              </div>

              <label className="block text-sm font-medium text-slate-700">
                Project Name <span className="text-rose-500">*</span>
                <span className="relative mt-1.5 block">
                  <Icon name="BriefcaseIcon" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    className={`${partnerInput} pl-9`}
                    value={form.name}
                    placeholder={enterPlaceholder('project name')}
                    onChange={(event) => set('name', event.target.value)}
                  />
                </span>
              </label>

              <div ref={industryRef} className="block text-sm font-medium text-slate-700">
                Industry <span className="text-rose-500">*</span>
                <span className="relative mt-1.5 block">
                  <Icon name="BriefcaseIcon" size={16} className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-slate-400" />
                  <input
                    className={`${partnerInput} pl-9`}
                    value={industryOpen ? industryQuery : form.industry}
                    placeholder={selectPlaceholder('industry')}
                    onFocus={() => {
                      setIndustryOpen(true);
                      setIndustryQuery(form.industry);
                    }}
                    onChange={(event) => {
                      setIndustryQuery(event.target.value);
                      setIndustryOpen(true);
                    }}
                  />
                  {industryOpen ? (
                    <div className="absolute left-0 right-0 top-[calc(100%+0.35rem)] z-20 max-h-56 overflow-auto rounded-2xl border border-slate-200 bg-white py-1 shadow-lg">
                      {filteredIndustries.length ? filteredIndustries.map((item) => (
                        <button
                          key={item}
                          type="button"
                          className={`flex w-full px-4 py-2 text-left text-sm hover:bg-violet-50 ${form.industry === item ? 'bg-violet-50 font-semibold text-violet-700' : 'text-slate-700'}`}
                          onClick={() => {
                            set('industry', item);
                            setIndustryQuery(item);
                            setIndustryOpen(false);
                          }}
                        >
                          {item}
                        </button>
                      )) : (
                        <p className="px-4 py-3 text-sm text-slate-400">No matching industries</p>
                      )}
                    </div>
                  ) : null}
                </span>
              </div>
            </div>

            <div className="space-y-5 border-t border-slate-100 pt-8">
              <div className="flex items-start gap-3">
                <FieldIcon name="PlayCircleIcon" itemKey="youtube" />
                <h2 className="inline-flex items-center font-semibold text-slate-900">
                  Add Social Media Handles
                  <FieldHint text="Add your own accounts or pages across platforms. Competitors are added later during research." />
                </h2>
              </div>

              <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  className={`rounded-full px-4 py-1.5 text-sm font-semibold ${entryMode === 'search' ? 'bg-violet-600 text-white' : 'text-slate-500'}`}
                  onClick={() => { setEntryMode('search'); setError(''); setPreview(null); }}
                >
                  Search & Select
                </button>
                <button
                  type="button"
                  className={`rounded-full px-4 py-1.5 text-sm font-semibold ${entryMode === 'link' ? 'bg-violet-600 text-white' : 'text-slate-500'}`}
                  onClick={() => { setEntryMode('link'); setError(''); setPreview(null); }}
                >
                  Add Page Link
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {accountPlatforms.map((row) => {
                  const id = asPlatform(row.code);
                  return (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => {
                        setActivePlatform(id);
                        setPreview(null);
                        setChannelInput('');
                        setPageLink('');
                        setError('');
                      }}
                      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${activePlatform === id ? 'border-violet-300 bg-violet-50 text-violet-700' : 'border-slate-200 text-slate-500'}`}
                    >
                      <PlatformLogo platform={id} className="h-4 w-4" />
                      {row.name}
                    </button>
                  );
                })}
              </div>
              {!accountPlatforms.length ? (
                <p className="rounded-2xl border border-dashed border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  No platforms are enabled for account selection. Ask a Super Admin to enable platforms in Settings.
                </p>
              ) : null}
              {entryMode === 'search' && accountPlatforms.find((row) => row.code === activePlatform) && !accountPlatforms.find((row) => row.code === activePlatform)?.search_capability ? (
                <p className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500">
                  Search is not available for {copy.label} yet. Use Add Page Link instead.
                </p>
              ) : null}

              {entryMode === 'search' ? (
                <label className="block text-sm font-medium text-slate-700">
                  Search {copy.entity}
                  <span className="mt-1.5 block">
                    <PageSearchField
                      platform={activePlatform}
                      value={channelInput}
                      selected={preview}
                      onQuery={(next) => { setChannelInput(next); setPreview(null); setError(''); }}
                      onSelect={(hit) => {
                        setPreview(hit);
                        setChannelInput(hit.channelName || hit.channelHandle || hit.youtubeChannelId);
                        addAccount(hit);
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
                      placeholder="https://… or @handle"
                      onChange={(event) => { setPageLink(event.target.value); setPreview(null); }}
                    />
                    <button type="button" className={partnerBtnSecondary} onClick={() => void resolveLink()}>Resolve</button>
                  </span>
                </label>
              )}

              {preview && entryMode === 'link' ? (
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
                      {preview.channelHandle ? `@${String(preview.channelHandle).replace(/^@/, '')}` : preview.channelUrl || preview.youtubeChannelId}
                      {preview.subscriberCount != null ? ` · ${metric(preview.subscriberCount)} ${copy.entity === 'page' ? 'followers' : 'subscribers'}` : ''}
                      {preview.manual ? ' · Unverified reference' : ''}
                    </p>
                  </div>
                  <button type="button" className={partnerBtnPrimary} onClick={() => addAccount(preview)}>
                    Add account
                  </button>
                  <button type="button" className="text-xs font-semibold text-slate-500 hover:text-rose-600" onClick={() => setPreview(null)}>
                    Dismiss
                  </button>
                </div>
              ) : null}

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">Selected Social Media Accounts</h3>
                {selectedByPlatform.length ? (
                  <div className="space-y-4">
                    {selectedByPlatform.map((group) => (
                      <div key={group.platform} className="space-y-2">
                        <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                          <PlatformLogo platform={group.platform} className="h-4 w-4" />
                          {PLATFORM_COPY[group.platform].label}
                        </p>
                        {group.rows.map((row) => {
                          const rowCopy = PLATFORM_COPY[row.platform];
                          return (
                            <div key={row.key} className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 px-3 py-2.5">
                              <PlatformLogo platform={row.platform} className="h-5 w-5 shrink-0" />
                              {row.thumbnailUrl ? (
                                <SafeImage
                                  src={row.thumbnailUrl}
                                  alt=""
                                  className="h-10 w-10 rounded-full object-cover"
                                  fallback={<span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-sm font-semibold text-slate-500">{String(row.channelName || 'C').slice(0, 1).toUpperCase()}</span>}
                                />
                              ) : (
                                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-sm font-semibold text-slate-500">{String(row.channelName || 'C').slice(0, 1).toUpperCase()}</span>
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-medium text-slate-900">{row.channelName || 'Untitled'}</p>
                                <p className="truncate text-xs text-slate-500">
                                  {row.channelHandle
                                    ? `@${String(row.channelHandle).replace(/^@/, '')}`
                                    : row.channelUrl || row.youtubeChannelId}
                                  {row.subscriberCount != null ? ` · ${metric(row.subscriberCount)} ${rowCopy.entity === 'page' ? 'followers' : 'subscribers'}` : ''}
                                  {row.manual ? ' · Unverified' : ''}
                                </p>
                              </div>
                              <button
                                type="button"
                                className="shrink-0 text-xs font-semibold text-slate-400 hover:text-rose-600"
                                onClick={() => removeAccount(row.key)}
                              >
                                Remove
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-sm text-slate-500">
                    No accounts selected yet. Search or paste a link for each platform you want to include.
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-6">
              <Link href="/projects" className={partnerBtnSecondary}>Cancel</Link>
              <button
                type="button"
                className="inline-flex items-center justify-center rounded-full bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#6D28D9] disabled:opacity-50"
                disabled={busy}
                onClick={() => void create()}
              >
                {busy ? 'Creating…' : 'Create Project'}
              </button>
            </div>
          </div>
        </section>

        <CreateHero platforms={enabledCodes} />
      </div>

      {created ? (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]" role="status">
          <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-2xl">
            <span className="mx-auto mb-4 inline-flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600" style={{ animation: 'create-glow 1.8s ease-in-out infinite' }}>
              <Icon name="CheckIcon" size={32} />
            </span>
            <h2 className="font-bricolage text-2xl font-semibold text-slate-900">Project created</h2>
            <p className="mt-2 text-sm text-slate-500">
              {created.name}{created.code ? ` (${created.code})` : ''} is ready with {created.count} linked account{created.count === 1 ? '' : 's'}.
            </p>
            <button
              type="button"
              className={`${partnerBtnPrimary} mt-6`}
              onClick={() => router.push(projectPath(created))}
            >
              Open Project Details
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
