'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { createPortal } from 'react-dom';
import AdminAlert from '@/components/admin/AdminAlert';
import PageLoader from '@/components/admin/youtube/PageLoader';
import { allow, rememberProject, useYoutubeAccess, yt } from '@/components/admin/youtube/YoutubeFrame';
import { partnerBtnPrimary, partnerBtnSecondary, partnerInput } from '@/components/partner/PartnerUi';
import Icon from '@/components/ui/AppIcon';
import NavIcon from '@/components/ui/NavIcon';
import type { HomeProject } from '@/lib/youtube/home-display';
import { projectPath } from '@/lib/youtube/home-display';
import { asProjectStatus } from '@/lib/youtube/project-status';
import IndustryBadge from '@/components/admin/youtube/IndustryBadge';
import { useResearchPlatforms } from '@/components/admin/youtube/useResearchPlatforms';
import { asPlatform } from '@/lib/research/platforms';

type Counts = { all: number; todo: number; active: number; completed: number };

function formatCreated(value?: string) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
}

function projectHref(project: HomeProject) {
  return projectPath(project);
}

function editHref(project: HomeProject) {
  return projectPath(project, '/edit');
}

export default function ProjectsBoard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const access = useYoutubeAccess();
  const manage = allow(access, 'youtube_research.channels.manage');
  const { platforms: catalogPlatforms } = useResearchPlatforms({ enabledOnly: true });

  const initialPlatform = searchParams.get('platform') || 'all';
  const initialIndustry = searchParams.get('industry') || '';
  const initialBucket = searchParams.get('bucket') || 'all';
  const createPlatform = searchParams.get('create') || '';
  const researchPick = searchParams.get('research') === '1';

  const [rows, setRows] = useState<HomeProject[]>([]);
  const [counts, setCounts] = useState<Counts>({ all: 0, todo: 0, active: 0, completed: 0 });
  const [industries, setIndustries] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [q, setQ] = useState('');
  const [bucket, setBucket] = useState(initialBucket);
  const [industry, setIndustry] = useState(initialIndustry);
  const [platform, setPlatform] = useState(initialPlatform);
  const [sort, setSort] = useState<'name_asc' | 'name_desc' | 'created_asc' | 'created_desc' | 'updated_desc'>('created_desc');
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [menu, setMenu] = useState('');
  const [busy, setBusy] = useState('');
  const [rename, setRename] = useState<{ id: string; name: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<HomeProject | null>(null);
  const [menuPos, setMenuPos] = useState({ top: 0, right: 0 });
  const menuRef = useRef<HTMLDivElement>(null);

  const load = async (opts?: { page?: number; q?: string; industry?: string; platform?: string; sort?: string; bucket?: string }) => {
    const nextPage = opts?.page ?? page;
    const nextQ = opts?.q ?? q;
    const nextIndustry = opts?.industry ?? industry;
    const nextPlatform = opts?.platform ?? platform;
    const nextSort = opts?.sort ?? sort;
    const nextBucket = opts?.bucket ?? bucket;
    const params = new URLSearchParams({
      bucket: nextBucket || 'all',
      q: nextQ,
      page: String(nextPage),
      pageSize: String(pageSize),
      sort: nextSort,
    });
    if (nextIndustry) params.set('industry', nextIndustry);
    if (nextPlatform && nextPlatform !== 'all') params.set('platform', nextPlatform);
    const body = await yt(`projects?${params}`);
    setRows(body.rows || []);
    setTotal(body.total || 0);
    if (body.counts) setCounts(body.counts);
    if (Array.isArray(body.industries)) setIndustries(body.industries);
    setSelected([]);
  };

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      load({ page: 1 })
        .then(() => { if (!cancelled) setPage(1); })
        .catch((err) => { if (!cancelled) setError(err.message); })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, loading ? 0 : 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, industry, platform, sort, bucket]);

  useEffect(() => {
    if (!createPlatform || !manage) return;
    router.replace(`/projects/new?platform=${encodeURIComponent(createPlatform)}`);
  }, [createPlatform, manage, router]);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenu('');
    };
    const onScroll = () => setMenu('');
    document.addEventListener('mousedown', close);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, []);

  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const showingFrom = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const showingTo = Math.min(total, page * pageSize);

  const allOnPageSelected = rows.length > 0 && rows.every((row) => selected.includes(row.id));

  const toggleSort = (field: 'name' | 'created') => {
    if (field === 'name') setSort((current) => (current === 'name_asc' ? 'name_desc' : 'name_asc'));
    else setSort((current) => (current === 'created_asc' ? 'created_desc' : 'created_asc'));
  };

  const goResearch = (project: HomeProject) => {
    rememberProject(project.id);
    router.push(projectPath(project, '/research'));
  };

  const run = async (id: string, work: () => Promise<void>) => {
    setBusy(id);
    setError('');
    try {
      await work();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setBusy('');
      setMenu('');
    }
  };

  const openMenu = (projectId: string, event: ReactMouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setMenuPos({ top: rect.bottom + 6, right: window.innerWidth - rect.right });
    setMenu(menu === projectId ? '' : projectId);
  };

  const menuProject = rows.find((row) => row.id === menu);

  const bulkArchive = async () => {
    if (!selected.length || !manage) return;
    setBusy('bulk');
    setError('');
    try {
      await Promise.all(selected.map((id) => yt(`projects/${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'completed' }) })));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not archive projects');
    } finally {
      setBusy('');
    }
  };

  const createHref = useMemo(() => {
    if (platform && platform !== 'all') return `/projects/new?platform=${encodeURIComponent(platform)}`;
    return '/projects/new';
  }, [platform]);

  if (loading) return <PageLoader label="Loading projects…" />;

  return (
    <div className="flex min-h-[calc(100dvh-8.5rem)] flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-bricolage text-3xl font-bold tracking-tight text-slate-900">Projects</h1>
          <p className="mt-1 text-sm text-slate-500">Manage and track all your research projects.</p>
        </div>
      </div>

      {researchPick ? (
        <AdminAlert>
          Select a project and click <span className="font-semibold">Research</span> to choose a platform and start a new research.
        </AdminAlert>
      ) : null}
      {error ? <AdminAlert variant="error">{error}</AdminAlert> : null}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative mx-auto min-w-0 w-full max-w-xl flex-1">
          <Icon name="MagnifyingGlassIcon" size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            className="w-full rounded-full border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-700 shadow-sm placeholder:text-slate-400 focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-100"
            placeholder="Search projects..."
            value={q}
            onChange={(event) => setQ(event.target.value)}
          />
        </div>
        <select
          className="w-full rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 shadow-sm focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-100 lg:w-48"
          value={industry}
          onChange={(event) => setIndustry(event.target.value)}
          aria-label="Filter by industry"
        >
          <option value="">All Industries</option>
          {industries.map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
        {platform !== 'all' ? (
          <select
            className="w-full rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 shadow-sm focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-100 lg:w-44"
            value={platform}
            onChange={(event) => setPlatform(event.target.value)}
            aria-label="Filter by platform"
          >
            <option value="all">All Platforms</option>
            {catalogPlatforms.map((row) => (
              <option key={row.id} value={asPlatform(row.code)}>{row.name}</option>
            ))}
          </select>
        ) : null}
        {manage ? (
          <Link href={createHref} className="inline-flex items-center justify-center whitespace-nowrap rounded-full bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#6D28D9]">
            + Create Project
          </Link>
        ) : null}
      </div>

      {selected.length > 0 && manage ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-100 bg-violet-50/80 px-4 py-3">
          <p className="text-sm font-medium text-violet-800">{selected.length} selected</p>
          <div className="flex gap-2">
            <button type="button" className={partnerBtnSecondary} onClick={() => setSelected([])}>Clear</button>
            <button type="button" className={partnerBtnPrimary} disabled={busy === 'bulk'} onClick={() => void bulkArchive()}>
              Archive selected
            </button>
          </div>
        </div>
      ) : null}

      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
        <div className="min-h-0 flex-1 overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="w-12 px-4 py-3.5">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                    checked={allOnPageSelected}
                    onChange={(event) => {
                      if (event.target.checked) setSelected(rows.map((row) => row.id));
                      else setSelected([]);
                    }}
                    aria-label="Select all projects on this page"
                  />
                </th>
                <th className="px-4 py-3.5">
                  <button type="button" className="inline-flex items-center gap-1 hover:text-slate-700" onClick={() => toggleSort('name')}>
                    Project Name
                    <Icon name="ChevronUpDownIcon" size={14} className="text-slate-300" />
                  </button>
                </th>
                <th className="px-4 py-3.5">Industry</th>
                <th className="px-4 py-3.5">
                  <button type="button" className="inline-flex items-center gap-1 hover:text-slate-700" onClick={() => toggleSort('created')}>
                    Created On
                    <Icon name="ChevronUpDownIcon" size={14} className="text-slate-300" />
                  </button>
                </th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((project) => {
                const checked = selected.includes(project.id);
                return (
                  <tr key={project.id} className="border-t border-slate-50 hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                        checked={checked}
                        onChange={(event) => {
                          setSelected((current) =>
                            event.target.checked ? [...current, project.id] : current.filter((id) => id !== project.id)
                          );
                        }}
                        aria-label={`Select ${project.name}`}
                      />
                    </td>
                    <td className="px-4 py-3.5">
                      <button type="button" className="text-left" onClick={() => router.push(projectHref(project))}>
                        <span className="block font-semibold text-slate-900">{project.name}</span>
                        <span className="mt-0.5 block text-xs text-slate-400">{project.project_code || '—'}</span>
                      </button>
                    </td>
                    <td className="px-4 py-3.5">
                      <IndustryBadge industry={project.industry} />
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{formatCreated(project.created_at || project.updated_at)}</td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-3.5 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-100"
                          onClick={() => goResearch(project)}
                        >
                          <Icon name="MagnifyingGlassIcon" size={14} />
                          Research
                        </button>
                        <button
                          type="button"
                          className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          aria-label="View project"
                          onClick={() => router.push(projectHref(project))}
                        >
                          <Icon name="EyeIcon" size={16} />
                        </button>
                        {manage ? (
                          <button
                            type="button"
                            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            aria-label="Edit project"
                            onClick={() => router.push(editHref(project))}
                          >
                            <Icon name="PencilSquareIcon" size={16} />
                          </button>
                        ) : null}
                        {manage ? (
                          <button
                            type="button"
                            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            aria-label="More actions"
                            onClick={(event) => openMenu(project.id, event)}
                          >
                            <Icon name="EllipsisVerticalIcon" size={18} />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {!rows.length ? (
          <p className="px-4 py-16 text-center text-sm text-slate-500">
            No projects match these filters. Create a project to start researching.
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3">
          <p className="text-xs text-slate-500">
            Showing {showingFrom}-{showingTo} of {total} projects
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-500 disabled:opacity-40"
              disabled={page <= 1}
              onClick={() => {
                const next = page - 1;
                setPage(next);
                void load({ page: next }).catch((err) => setError(err.message));
              }}
              aria-label="Previous page"
            >
              <Icon name="ChevronLeftIcon" size={16} />
            </button>
            {Array.from({ length: Math.min(pageCount, 5) }, (_, index) => {
              const n = index + 1;
              return (
                <button
                  key={n}
                  type="button"
                  className={`min-w-8 rounded-md px-2.5 py-1.5 text-sm font-semibold ${page === n ? 'bg-[#7C3AED] text-white' : 'text-slate-500 hover:bg-slate-100'}`}
                  onClick={() => {
                    setPage(n);
                    void load({ page: n }).catch((err) => setError(err.message));
                  }}
                >
                  {n}
                </button>
              );
            })}
            <button
              type="button"
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-500 disabled:opacity-40"
              disabled={page >= pageCount}
              onClick={() => {
                const next = page + 1;
                setPage(next);
                void load({ page: next }).catch((err) => setError(err.message));
              }}
              aria-label="Next page"
            >
              <Icon name="ChevronRightIcon" size={16} />
            </button>
          </div>
        </div>
      </section>

      {menu && menuProject && typeof document !== 'undefined'
        ? createPortal(
          <div
            ref={menuRef}
            className="fixed z-[80] w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 text-sm shadow-lg"
            style={{ top: menuPos.top, right: menuPos.right }}
          >
            <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-slate-50" onClick={() => { setRename({ id: menuProject.id, name: menuProject.name }); setMenu(''); }}>
              <NavIcon name="PencilSquareIcon" itemKey="rename" className="h-7 w-7 rounded-lg" size={14} /> Rename
            </button>
            <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-slate-50 disabled:opacity-50" disabled={busy === menuProject.id} onClick={() => run(menuProject.id, async () => { await yt(`projects/${menuProject.id}/duplicate`, { method: 'POST', body: '{}' }); })}>
              <NavIcon name="DocumentDuplicateIcon" itemKey="duplicate" delay={80} className="h-7 w-7 rounded-lg" size={14} /> Duplicate
            </button>
            {asProjectStatus(menuProject.status) === 'completed' ? (
              <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-slate-50" onClick={() => run(menuProject.id, async () => { await yt(`projects/${menuProject.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'active' }) }); })}>
                <NavIcon name="ArrowPathIcon" itemKey="restore" delay={160} className="h-7 w-7 rounded-lg" size={14} /> Restore
              </button>
            ) : !menuProject.legacy ? (
              <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-slate-50" onClick={() => run(menuProject.id, async () => { await yt(`projects/${menuProject.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'completed' }) }); })}>
                <NavIcon name="ArchiveBoxIcon" itemKey="complete" delay={160} className="h-7 w-7 rounded-lg" size={14} /> Archive
              </button>
            ) : null}
            {!menuProject.legacy ? (
              <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left text-rose-600 hover:bg-rose-50" onClick={() => { setConfirmDelete(menuProject); setMenu(''); }}>
                <NavIcon name="TrashIcon" itemKey="delete" delay={240} className="h-7 w-7 rounded-lg" size={14} /> Delete
              </button>
            ) : null}
          </div>,
          document.body,
        )
        : null}

      {rename ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4">
          <form
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"
            onSubmit={(event) => {
              event.preventDefault();
              const name = rename.name.trim();
              if (name.length < 2) return;
              run(rename.id, async () => { await yt(`projects/${rename.id}`, { method: 'PATCH', body: JSON.stringify({ name }) }); }).finally(() => setRename(null));
            }}
          >
            <h2 className="font-bricolage text-lg font-semibold text-slate-900">Rename project</h2>
            <input className={`${partnerInput} mt-3`} value={rename.name} onChange={(event) => setRename({ ...rename, name: event.target.value })} autoFocus />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className={partnerBtnSecondary} onClick={() => setRename(null)}>Cancel</button>
              <button type="submit" className={partnerBtnPrimary} disabled={busy === rename.id}>Save</button>
            </div>
          </form>
        </div>
      ) : null}

      {confirmDelete ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            <h2 className="font-bricolage text-lg font-semibold text-slate-900">Delete project?</h2>
            <p className="mt-2 text-sm text-slate-500">
              <span className="font-semibold text-slate-800">{confirmDelete.name}</span> will be permanently removed. Research data tied to this project may become inaccessible.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className={partnerBtnSecondary} onClick={() => setConfirmDelete(null)}>Cancel</button>
              <button
                type="button"
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                disabled={busy === confirmDelete.id}
                onClick={() => {
                  const id = confirmDelete.id;
                  run(id, async () => { await yt(`projects/${id}`, { method: 'DELETE' }); }).finally(() => setConfirmDelete(null));
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
