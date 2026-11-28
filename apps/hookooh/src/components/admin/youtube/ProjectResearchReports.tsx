'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { createPortal } from 'react-dom';
import AdminAlert from '@/components/admin/AdminAlert';
import PageLoader from '@/components/admin/youtube/PageLoader';
import { downloadResearchReport } from '@/components/admin/youtube/research-ui';
import { rememberProject, yt } from '@/components/admin/youtube/YoutubeFrame';
import { PlatformLogo } from '@/components/marketing/BrandIcons';
import Icon from '@/components/ui/AppIcon';
import { PLATFORM_COPY, RESEARCH_PLATFORMS, researchOpenHref } from '@/lib/research/platforms';
import { projectPath } from '@/lib/youtube/home-display';

type ReportRow = {
  id: string;
  project_id: string;
  name?: string;
  report_type?: string;
  status?: string;
  generated_at?: string;
  platform?: string;
  analysis_mode?: string;
  analysis_type_label?: string;
  items_label?: string;
  subtitle?: string;
  project_name?: string | null;
  project_code?: string | null;
  video_count?: number;
  channel_count?: number;
};

const REPORT_TYPE_OPTIONS = [
  { id: 'all', label: 'All Report Types' },
  { id: 'performance', label: 'Performance' },
  { id: 'gap', label: 'Gap Analysis' },
  { id: 'competitor', label: 'Competitor' },
  { id: 'executive', label: 'Executive' },
  { id: 'high_performing', label: 'High-Performing' },
  { id: 'improvement_plan', label: 'Improvement Plan' },
];

const DATE_OPTIONS = [
  { id: '7', label: 'Last 7 Days', days: 7 },
  { id: '30', label: 'Last 30 Days', days: 30 },
  { id: '90', label: 'Last 90 Days', days: 90 },
  { id: 'all', label: 'All Time', days: 0 },
];

function formatCreated(value?: string) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function cleanTitle(name?: string | null) {
  return String(name || 'Research report').replace(/\s*[·•\-–]\s*\d+\s*(videos?|channels?)\s*$/i, '').trim() || 'Research report';
}

export default function ProjectResearchReports({ projectId }: { projectId: string }) {
  const router = useRouter();
  const search = useSearchParams();
  const sessionId = search?.get('session')
    || (typeof window !== 'undefined' ? window.sessionStorage.getItem('hookooh_research_session') || '' : '');
  const [project, setProject] = useState<{ id: string; name: string; project_code?: string | null; platform?: string } | null>(null);
  const [projects, setProjects] = useState<{ id: string; name: string; project_code?: string | null }[]>([]);
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [q, setQ] = useState('');
  const [filterProject, setFilterProject] = useState(projectId || 'all');

  useEffect(() => {
    setFilterProject(projectId || 'all');
  }, [projectId]);
  const [platformTab, setPlatformTab] = useState('all');
  const [reportType, setReportType] = useState('all');
  const [range, setRange] = useState('30');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [menu, setMenu] = useState('');
  const [menuPos, setMenuPos] = useState({ top: 0, right: 0 });
  const menuRef = useRef<HTMLDivElement>(null);

  const loadReports = async () => {
    const days = DATE_OPTIONS.find((item) => item.id === range)?.days || 0;
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (filterProject && filterProject !== 'all') params.set('projectId', filterProject);
    if (reportType !== 'all') params.set('reportType', reportType);
    if (days) params.set('days', String(days));
    if (sessionId) params.set('session', sessionId);
    const reportsBody = await yt(`research-reports?${params}`);
    setRows(reportsBody.rows || []);
  };

  const loadMeta = async () => {
    const [projectBody, projectsBody] = await Promise.all([
      projectId ? yt(`projects/${projectId}?lite=1`).catch(() => null) : Promise.resolve(null),
      sessionId ? Promise.resolve({ rows: [] }) : yt('projects?bucket=all&page=1&pageSize=30&lite=1').catch(() => ({ rows: [] })),
    ]);
    if (projectBody) {
      setProject({
        id: projectBody.id,
        name: projectBody.name,
        project_code: projectBody.project_code,
        platform: projectBody.platform,
      });
      rememberProject(projectBody.id);
      setFilterProject(projectBody.id);
    }
    setProjects((projectsBody.rows || []).map((row: any) => ({
      id: row.id,
      name: row.name,
      project_code: row.project_code,
    })));
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    loadReports()
      .catch((err) => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    loadMeta().catch(() => undefined);
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, filterProject, reportType, range, sessionId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadReports().catch((err) => setError(err.message));
    }, 250);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenu('');
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const filtered = useMemo(() => {
    if (platformTab === 'all') return rows;
    return rows.filter((row) => (row.platform || 'youtube') === platformTab);
  }, [rows, platformTab]);

  const counts = useMemo(() => {
    const base = { all: rows.length, youtube: 0, facebook: 0, instagram: 0, linkedin: 0 };
    for (const row of rows) {
      const key = String(row.platform || 'youtube') as keyof typeof base;
      if (key in base && key !== 'all') base[key] += 1;
    }
    return base;
  }, [rows]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);
  const showingFrom = filtered.length === 0 ? 0 : (page - 1) * pageSize + 1;
  const showingTo = Math.min(filtered.length, page * pageSize);
  const allSelected = pageRows.length > 0 && pageRows.every((row) => selected.includes(row.id));
  const menuRow = rows.find((row) => row.id === menu);

  const openMenu = (id: string, event: ReactMouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setMenuPos({ top: rect.bottom + 6, right: window.innerWidth - rect.right });
    setMenu(menu === id ? '' : id);
  };

  const newResearchHref = projectId
    ? (project ? projectPath(project, '/research') : `/projects/${projectId}/research`)
    : '/research/new';

  const viewReport = (row: ReportRow) => {
    rememberProject(row.project_id);
    router.push(`/youtube/reports/${row.id}`);
  };

  const remove = async (row: ReportRow) => {
    if (!window.confirm(`Delete “${cleanTitle(row.name)}”?`)) return;
    setBusy(`delete:${row.id}`);
    setMenu('');
    try {
      await yt(`projects/${row.project_id}/research-reports/${row.id}`, { method: 'DELETE' });
      setMessage('Report deleted.');
      await loadReports();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete report');
    } finally {
      setBusy('');
    }
  };

  const download = async (row: ReportRow) => {
    setBusy(`dl:${row.id}`);
    setMenu('');
    try {
      await downloadResearchReport(row.project_id, row.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not download report');
    } finally {
      setBusy('');
    }
  };

  if (loading) return <PageLoader label="Loading research reports…" />;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-slate-500">
          {project ? (
            <>
              <Link href="/projects" className="font-medium text-violet-700 hover:text-violet-900">Projects</Link>
              {' › '}
              <Link href={projectPath(project)} className="font-medium text-violet-700 hover:text-violet-900">{project.name}</Link>
              {' › '}
              <Link href={projectPath(project, '/research')} className="font-medium text-violet-700 hover:text-violet-900">Research</Link>
              {' › Reports'}
            </>
          ) : (
            <>
              <Link href="/research/reports" className="font-medium text-violet-700 hover:text-violet-900">Research</Link>
              {' › Reports'}
            </>
          )}
        </p>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="inline-flex items-center gap-2 font-bricolage text-3xl font-bold tracking-tight text-slate-900">
              Research Reports
              {project?.platform ? <PlatformLogo platform={project.platform} className="h-7 w-7" /> : null}
            </h1>
            <p className="mt-1 text-sm text-slate-500">View, manage and download your analysis reports.</p>
          </div>
          <Link
            href={newResearchHref}
            className="inline-flex items-center justify-center rounded-full bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#6D28D9]"
          >
            + New Research
          </Link>
        </div>
      </div>

      {error ? <AdminAlert variant="error">{error}</AdminAlert> : null}
      {message ? <AdminAlert>{message}</AdminAlert> : null}

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-100 bg-slate-50/80 p-3 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Icon name="MagnifyingGlassIcon" size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            className="w-full rounded-full border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-700 shadow-sm placeholder:text-slate-400 focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-100"
            placeholder="Search reports by title, keyword or channel..."
            value={q}
            onChange={(event) => { setQ(event.target.value); setPage(1); }}
          />
        </div>
        <select
          className="rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 shadow-sm focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-100"
          value={filterProject}
          onChange={(event) => { setFilterProject(event.target.value); setPage(1); }}
        >
          <option value="all">All Projects</option>
          {projects.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}{item.project_code ? ` (${item.project_code})` : ''}
            </option>
          ))}
        </select>
        <select
          className="rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 shadow-sm focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-100"
          value={platformTab === 'all' ? 'all' : platformTab}
          onChange={(event) => { setPlatformTab(event.target.value); setPage(1); }}
        >
          <option value="all">All Platforms</option>
          {RESEARCH_PLATFORMS.map((id) => (
            <option key={id} value={id}>{PLATFORM_COPY[id].label}</option>
          ))}
        </select>
        <select
          className="rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 shadow-sm focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-100"
          value={reportType}
          onChange={(event) => { setReportType(event.target.value); setPage(1); }}
        >
          {REPORT_TYPE_OPTIONS.map((item) => (
            <option key={item.id} value={item.id}>{item.label}</option>
          ))}
        </select>
        <select
          className="rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 shadow-sm focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-100"
          value={range}
          onChange={(event) => { setRange(event.target.value); setPage(1); }}
        >
          {DATE_OPTIONS.map((item) => (
            <option key={item.id} value={item.id}>{item.label}</option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'all', label: `All Reports (${counts.all})` },
          { id: 'youtube', label: `YouTube (${counts.youtube})` },
          { id: 'facebook', label: `Facebook (${counts.facebook})` },
          { id: 'instagram', label: `Instagram (${counts.instagram})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => { setPlatformTab(tab.id); setPage(1); }}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${
              platformTab === tab.id ? 'bg-[#7C3AED] text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab.id !== 'all' ? <PlatformLogo platform={tab.id} className="h-4 w-4" /> : null}
            {tab.label}
          </button>
        ))}
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="w-12 px-4 py-3.5">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 text-violet-600"
                    checked={allSelected}
                    onChange={(event) => {
                      if (event.target.checked) setSelected(pageRows.map((row) => row.id));
                      else setSelected((current) => current.filter((id) => !pageRows.some((row) => row.id === id)));
                    }}
                    aria-label="Select all reports on this page"
                  />
                </th>
                <th className="px-4 py-3.5">Report Title</th>
                <th className="px-4 py-3.5">Project</th>
                <th className="px-4 py-3.5">Platform</th>
                <th className="px-4 py-3.5">Analysis Type</th>
                <th className="px-4 py-3.5">Items Analysed</th>
                <th className="px-4 py-3.5">
                  <span className="inline-flex items-center gap-1">
                    Created On
                    <Icon name="ChevronDownIcon" size={14} className="text-slate-300" />
                  </span>
                </th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((row) => {
                const checked = selected.includes(row.id);
                return (
                  <tr key={row.id} className="border-t border-slate-50 hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-slate-300 text-violet-600"
                        checked={checked}
                        onChange={(event) => {
                          setSelected((current) =>
                            event.target.checked ? [...current, row.id] : current.filter((id) => id !== row.id)
                          );
                        }}
                        aria-label={`Select ${cleanTitle(row.name)}`}
                      />
                    </td>
                    <td className="px-4 py-3.5">
                      <button type="button" className="flex items-start gap-3 text-left" onClick={() => viewReport(row)}>
                        <PlatformLogo platform={row.platform || 'youtube'} className="mt-0.5 h-6 w-6 shrink-0" />
                        <span>
                          <span className="block font-semibold text-slate-900">{cleanTitle(row.name)}</span>
                          <span className="mt-0.5 block text-xs text-slate-400">{row.subtitle || 'Video Analysis'}</span>
                        </span>
                      </button>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700">
                        {row.project_name || 'Project'}{row.project_code ? ` (${row.project_code})` : ''}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700">
                        <PlatformLogo platform={row.platform || 'youtube'} className="h-5 w-5" />
                        {PLATFORM_COPY[row.platform as keyof typeof PLATFORM_COPY]?.label || row.platform || 'YouTube'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{row.analysis_type_label || 'Specific Video'}</td>
                    <td className="px-4 py-3.5 text-slate-600">{row.items_label || '—'}</td>
                    <td className="px-4 py-3.5 text-slate-600">{formatCreated(row.generated_at)}</td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          onClick={() => viewReport(row)}
                        >
                          <Icon name="EyeIcon" size={14} />
                          View
                        </button>
                        <button
                          type="button"
                          className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          aria-label="More actions"
                          onClick={(event) => openMenu(row.id, event)}
                        >
                          <Icon name="EllipsisHorizontalIcon" size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {!pageRows.length ? (
          <div className="px-4 py-16 text-center">
            <p className="text-sm font-semibold text-slate-800">No research reports yet</p>
            <p className="mt-1 text-sm text-slate-500">Run a research analysis and save it to see reports here.</p>
            <Link href={newResearchHref} className="mt-4 inline-flex rounded-full bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white">
              + New Research
            </Link>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3">
          <p className="text-xs text-slate-500">Showing {showingFrom} – {showingTo} of {filtered.length} reports.</p>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-500">
              Rows per page:
              <select
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm"
                value={pageSize}
                onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}
              >
                {[10, 20, 50].map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-500 disabled:opacity-40"
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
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
                    onClick={() => setPage(n)}
                  >
                    {n}
                  </button>
                );
              })}
              <button
                type="button"
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-500 disabled:opacity-40"
                disabled={page >= pageCount}
                onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
                aria-label="Next page"
              >
                <Icon name="ChevronRightIcon" size={16} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {menu && menuRow && typeof document !== 'undefined'
        ? createPortal(
          <div
            ref={menuRef}
            className="fixed z-[80] w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 text-sm shadow-lg"
            style={{ top: menuPos.top, right: menuPos.right }}
          >
            <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-slate-50" onClick={() => viewReport(menuRow)}>
              <Icon name="EyeIcon" size={16} /> View
            </button>
            <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-slate-50 disabled:opacity-50" disabled={busy === `dl:${menuRow.id}`} onClick={() => void download(menuRow)}>
              <Icon name="ArrowDownTrayIcon" size={16} /> Download
            </button>
            <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-slate-50" onClick={() => { rememberProject(menuRow.project_id); router.push(researchOpenHref(menuRow.platform || 'youtube')); }}>
              <Icon name="MagnifyingGlassIcon" size={16} /> Open research
            </button>
            <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left text-rose-600 hover:bg-rose-50 disabled:opacity-50" disabled={busy === `delete:${menuRow.id}`} onClick={() => void remove(menuRow)}>
              <Icon name="TrashIcon" size={16} /> Delete
            </button>
          </div>,
          document.body,
        )
        : null}
    </div>
  );
}
