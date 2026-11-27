'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import AdminAlert from '@/components/admin/AdminAlert';
import PageLoader from '@/components/admin/youtube/PageLoader';
import { ChannelStack, ProjectStatusBadge } from '@/components/admin/youtube/ProjectMarks';
import { rememberProject, useYoutubePageBase, yt } from '@/components/admin/youtube/YoutubeFrame';
import { PlatformLogo } from '@/components/marketing/BrandIcons';
import { PLATFORM_COPY, RESEARCH_PLATFORMS, platformCopy, researchOpenHref } from '@/lib/research/platforms';
import Icon from '@/components/ui/AppIcon';
import { firstNameFrom, greetingForHour, type HomeProject } from '@/lib/youtube/home-display';

const RANGES = [
  { id: '7', label: 'Last 7 days' },
  { id: '30', label: 'Last 30 days' },
  { id: '90', label: 'Last 90 days' },
  { id: 'custom', label: 'Custom range' },
];

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] || 'U') + (parts[1]?.[0] || '')).toUpperCase();
}

export default function YoutubeActivityDashboard({
  initialHome = null,
  initialFirstName = 'there',
  initialManage = false,
}: {
  initialHome?: Record<string, any> | null;
  initialFirstName?: string;
  initialManage?: boolean;
}) {
  const router = useRouter();
  const base = useYoutubePageBase();
  const [manage, setManage] = useState(initialManage);
  const [home, setHome] = useState<Record<string, any> | null>(initialHome);
  const [firstName, setFirstName] = useState(initialFirstName);
  const [range, setRange] = useState('30');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(!initialHome);

  useEffect(() => {
    if (initialHome) {
      yt('session')
        .then((session) => {
          if (session.firstName) setFirstName(session.firstName);
          else if (session.name || session.email) setFirstName(firstNameFrom(session.name, session.email));
          if (Array.isArray(session.permissions)) setManage(session.permissions.includes('youtube_research.channels.manage'));
        })
        .catch(() => undefined);
      return;
    }
    Promise.all([yt('home'), yt('session').catch(() => ({}))])
      .then(([body, session]) => {
        setHome(body);
        if (session.firstName) setFirstName(session.firstName);
        else setFirstName(firstNameFrom(session.name, session.email));
        setManage(Array.isArray(session.permissions) && session.permissions.includes('youtube_research.channels.manage'));
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [initialHome]);

  const stats = home?.stats || {};
  const projects: HomeProject[] = home?.projects || [];
  const platformCounts = new Map(
    (Array.isArray(home?.platforms) ? home.platforms : []).map((row: { id?: string; count?: number }) => [String(row.id || ''), Number(row.count || 0)]),
  );
  const team = home?.team || [];
  const rangeBounds = useMemo(() => {
    if (range === 'custom') {
      const from = customFrom ? new Date(`${customFrom}T00:00:00`).getTime() : 0;
      const to = customTo ? new Date(`${customTo}T23:59:59`).getTime() : Date.now();
      return { from: Number.isFinite(from) ? from : 0, to: Number.isFinite(to) ? to : Date.now() };
    }
    return { from: Date.now() - Number(range) * 86400000, to: Date.now() };
  }, [range, customFrom, customTo]);

  const inRange = (value?: string) => {
    if (!value) return false;
    const ts = new Date(value).getTime();
    return Number.isFinite(ts) && ts >= rangeBounds.from && ts <= rangeBounds.to;
  };

  const recent = useMemo(
    () => projects.filter((row) => !row.updated_at || inRange(row.updated_at) || inRange(row.created_at)).slice(0, 6),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projects, rangeBounds.from, rangeBounds.to],
  );

  const todo = Number(stats.todoProjects || 0);
  const active = Number(stats.activeProjects || 0);
  const completed = Number(stats.completedProjects || 0);
  const total = Number(stats.totalProjects || todo + active + completed);
  const newInRange = projects.filter((row) => inRange(row.created_at || row.updated_at)).length;

  const open = (project: HomeProject) => {
    rememberProject(project.id);
    router.push(researchOpenHref(project.platform || 'youtube'));
  };

  if (loading) return <PageLoader label="Loading dashboard…" />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-bricolage text-3xl font-bold tracking-tight text-slate-900">{greetingForHour()}, {firstName}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 shadow-sm">
            <Icon name="CalendarDaysIcon" size={16} />
            <select className="bg-transparent outline-none" value={range} onChange={(event) => setRange(event.target.value)}>
              {RANGES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>
          {range === 'custom' ? (
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm">
              <input type="date" className="bg-transparent outline-none" value={customFrom} onChange={(event) => setCustomFrom(event.target.value)} aria-label="From date" />
              <span className="text-slate-300">–</span>
              <input type="date" className="bg-transparent outline-none" value={customTo} onChange={(event) => setCustomTo(event.target.value)} aria-label="To date" />
            </div>
          ) : null}
        </div>
      </div>
      {error ? <AdminAlert variant="error">{error}</AdminAlert> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Total Projects', value: total, hint: `+${newInRange} this period`, icon: 'FolderIcon', card: 'bg-violet-50/80', iconBg: 'bg-violet-100 text-violet-600', href: '/projects' },
          { label: 'To Do', value: todo, hint: total ? `${Math.round((todo / total) * 100)}% of total` : '0% of total', icon: 'PlayCircleIcon', card: 'bg-sky-50/80', iconBg: 'bg-sky-100 text-sky-600', href: '/projects?bucket=todo' },
          { label: 'In Progress', value: active, hint: total ? `${Math.round((active / total) * 100)}% of total` : '0% of total', icon: 'BoltIcon', card: 'bg-amber-50/80', iconBg: 'bg-amber-100 text-amber-600', href: '/projects?bucket=active' },
          { label: 'Completed', value: completed, hint: total ? `${Math.round((completed / total) * 100)}% of total` : '0% of total', icon: 'CheckCircleIcon', card: 'bg-emerald-50/80', iconBg: 'bg-emerald-100 text-emerald-600', href: '/projects?bucket=completed' },
        ].map((card) => (
          <Link key={card.label} href={card.href} className={`rounded-2xl border border-white/80 p-5 shadow-sm transition hover:shadow-md ${card.card}`}>
            <span className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl ${card.iconBg}`}>
              <Icon name={card.icon} size={20} />
            </span>
            <p className="mt-4 text-sm font-medium text-slate-500">{card.label}</p>
            <p className="mt-1 font-bricolage text-3xl font-bold tracking-tight text-slate-900">{card.value}</p>
            <p className="mt-1 text-xs text-slate-400">{card.hint}</p>
          </Link>
        ))}
      </div>

      <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
        <h2 className="font-bricolage text-lg font-semibold text-slate-900">Available platforms</h2>
        <p className="mt-1 text-sm text-slate-500">Research YouTube, Facebook, Instagram, and LinkedIn from here.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {RESEARCH_PLATFORMS.map((id) => {
            const copy = PLATFORM_COPY[id];
            const count = platformCounts.get(id) ?? projects.filter((row) => (row.platform || 'youtube') === id).length;
            return (
              <Link
                key={id}
                href={`/projects?platform=${id}`}
                className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm transition hover:border-violet-200 hover:shadow-md"
              >
                <PlatformLogo platform={id} className="h-10 w-10" />
                <p className="mt-4 font-semibold text-slate-900">{copy.label}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {count} {count === 1 ? 'project' : 'projects'}
                </p>
              </Link>
            );
          })}
        </div>
      </section>

      <div className="grid gap-3 lg:grid-cols-3">
        {[
          {
            href: `${base}/quick-analysis`,
            title: 'Quick Analysis',
            copy: 'Pick a platform, add video or post URLs, and compare them without a full project.',
            icon: 'BoltIcon',
            tint: 'bg-rose-50 text-rose-500',
          },
          {
            href: `${base}/quick-reports`,
            title: 'Quick Report',
            copy: 'Pick a platform, add video or post URLs, and download a comparison report.',
            icon: 'DocumentTextIcon',
            tint: 'bg-sky-50 text-sky-600',
          },
          {
            href: '/projects/new',
            title: 'New Project',
            copy: 'Create a research project to analyse your own channel.',
            icon: 'PlusIcon',
            tint: 'bg-violet-50 text-violet-600',
            hide: !manage,
          },
        ]
          .filter((item) => !item.hide)
          .map((item) => (
            <Link
              key={item.title}
              href={item.href}
              className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm transition hover:border-violet-200 hover:shadow-md"
            >
              <span className="flex min-w-0 items-start gap-3">
                <span className={`mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${item.tint}`}>
                  <Icon name={item.icon} size={18} />
                </span>
                <span>
                  <span className="block font-bricolage text-lg font-semibold text-slate-900">{item.title}</span>
                  <span className="mt-1 block text-sm leading-relaxed text-slate-500">{item.copy}</span>
                </span>
              </span>
              <Icon name="ChevronRightIcon" size={18} className="shrink-0 text-slate-300" />
            </Link>
          ))}
      </div>

      <div className="grid gap-3 xl:grid-cols-[1.45fr_0.9fr]">
        <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
          <div className="flex items-center justify-between px-5 py-4">
            <h2 className="font-bricolage text-lg font-semibold text-slate-900">Recent Projects</h2>
            <Link href="/projects" className="text-sm font-semibold text-violet-600 hover:text-violet-700">
              View all projects
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  <th className="px-5 py-2">Project name</th>
                  <th className="px-5 py-2">Platform</th>
                  <th className="px-5 py-2">Industry</th>
                  <th className="px-5 py-2">Status</th>
                  <th className="px-5 py-2">Updated</th>
                  <th className="px-5 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((project) => (
                  <tr key={project.id} className="border-t border-slate-50">
                    <td className="px-5 py-3">
                      <button type="button" className="flex items-center gap-2 text-left font-semibold text-slate-800" onClick={() => router.push(`/projects/${project.id}`)}>
                        <ChannelStack project={project} />
                        <span>
                          <span className="block truncate">{project.name}</span>
                          <span className="block text-[11px] font-normal text-slate-400">{project.project_code || ''}</span>
                        </span>
                      </button>
                    </td>
                    <td className="px-5 py-3">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                        <PlatformLogo platform={project.platform} className="h-5 w-5" />
                        {platformCopy(project.platform).label}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-slate-600">{project.industry || '—'}</td>
                    <td className="px-5 py-3"><ProjectStatusBadge status={project.status} /></td>
                    <td className="px-5 py-3 text-slate-500">{project.updated_at ? new Date(project.updated_at).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }) : '—'}</td>
                    <td className="px-5 py-3 text-right">
                      <button type="button" className="rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700 hover:bg-violet-100" onClick={() => open(project)}>Research</button>
                    </td>
                  </tr>
                ))}
                {!recent.length ? (
                  <tr><td colSpan={6} className="px-5 py-10 text-center text-slate-500">No projects in this range yet.</td></tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
          <div className="flex items-center justify-between gap-2 px-5 py-4">
            <h2 className="inline-flex items-center gap-2 font-bricolage text-lg font-semibold text-slate-900">
              <Icon name="UserGroupIcon" size={18} className="text-violet-500" /> Team Members
            </h2>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Link href="/team" className="text-sm font-semibold text-violet-600 hover:text-violet-700">
                View all
              </Link>
              <Link href="/team" className="inline-flex items-center rounded-full bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-violet-500">
                + Create Team
              </Link>
            </div>
          </div>
          <ul>
            {team.length ? team.map((member: { user_id: string; name: string; role: string; active?: boolean }) => (
              <li key={member.user_id} className="flex items-center gap-3 border-t border-slate-50 px-5 py-3">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-violet-100 text-xs font-bold text-violet-700">{initials(member.name)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-slate-800">{member.name}</span>
                  <span className="text-xs text-slate-400">{member.role === 'subscriber_admin' ? 'Admin' : 'Analyst'}</span>
                </span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${member.active !== false ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{member.active !== false ? 'Active' : 'Inactive'}</span>
                <Link href="/team" className="text-sm font-semibold text-violet-600">View</Link>
              </li>
            )) : (
              <li className="px-5 py-10 text-center text-sm text-slate-500">Invite people from Team to see them here.</li>
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}
