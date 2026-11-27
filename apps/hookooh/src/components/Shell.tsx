'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import AppHeaderActions from '@/components/AppHeaderActions';
import HookoohAvatar from '@/components/hookooh/HookoohAvatar';
import HookoohWidget from '@/components/hookooh/HookoohWidget';
import Icon from '@/components/ui/AppIcon';
import SafeImage from '@/components/ui/SafeImage';
import type { PlatformRole } from '@/lib/admin/roles';
import type { NavItem } from '@/lib/saas/catalog';
import { homePathForRole } from '@/lib/saas/portals';
import { APP_NAME } from '@/lib/brand';
import { RESEARCH_PLATFORMS } from '@/lib/research/platforms';

function SideNavIcon({ name, active, locked }: { name: string; active?: boolean; locked?: boolean }) {
  if (name === 'HookoohAgent') {
    return (
      <span
        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
          locked ? 'bg-slate-100 opacity-50' : active ? 'bg-violet-100' : 'bg-slate-100'
        }`}
      >
        <HookoohAvatar size={22} />
      </span>
    );
  }
  return (
    <span
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
        locked
          ? 'bg-slate-100 text-slate-300'
          : active
            ? 'bg-violet-100 text-violet-600'
            : 'bg-slate-100 text-slate-500'
      }`}
    >
      <Icon name={name || 'Squares2X2Icon'} size={16} />
    </span>
  );
}

function pathOf(href: string) {
  return href.split('?')[0];
}

function itemIsActive(pathname: string, href: string, key?: string) {
  const path = pathOf(href);
  if (key === 'research' || path === '/research/reports') {
    return (
      pathname === '/research/reports'
      || pathname.startsWith('/research/reports')
      || pathname.includes('/research/reports')
      || pathname === '/youtube/research/reports'
      || pathname.startsWith('/youtube/reports')
    );
  }
  if (key === 'research-new' || path === '/research/new') {
    return (
      pathname === '/research/new'
      || pathname === '/youtube/research/new'
      || /\/projects\/[^/]+\/research$/.test(pathname)
      || /\/projects\/[^/]+\/research\/(?!reports)/.test(pathname)
    );
  }
  if (key === 'setup') {
    return ['/settings', '/cms', '/branding', '/youtube/ai-training', '/youtube/hookooh'].some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );
  }
  if (path === '/youtube') return pathname === '/youtube' || pathname === '/home' || pathname === '/subscriber' || pathname === '/user';
  if (path === '/home' || path === '/subscriber' || path === '/user') {
    return pathname === path || pathname === '/home' || pathname === '/youtube';
  }
  if (path === '/projects') {
    return pathname === '/projects'
      || pathname === '/projects/new'
      || (/\/projects\/[^/]+$/.test(pathname))
      || (/\/projects\/[^/]+\/edit$/.test(pathname));
  }
  if (path === '/superadmin') return pathname === '/superadmin';
  if (path === '/admin') return pathname === '/admin';
  if (path === '/youtube/quick-analysis') {
    return pathname.startsWith('/youtube/quick-analysis') || pathname.startsWith('/youtube/quick-research');
  }
  if (path === '/youtube/quick-reports') {
    return pathname.startsWith('/youtube/quick-reports') || pathname.startsWith('/youtube/quick-report');
  }
  if (path === '/youtube/ai-training' || path === '/youtube/hookooh') {
    return pathname.startsWith('/youtube/ai-training') || pathname.startsWith('/youtube/hookooh');
  }
  return pathname === path || pathname.startsWith(`${path}/`);
}

function NavLink({
  item,
  nested = false,
}: {
  item: NavItem;
  index?: number;
  nested?: boolean;
}) {
  const pathname = usePathname() || '';
  const active = itemIsActive(pathname, item.href, item.key);
  const className = item.locked
    ? `${nested ? 'ml-4' : ''} flex items-center gap-3 rounded-2xl px-2.5 py-2 text-sm font-medium text-slate-400 hover:bg-slate-50 ${active ? 'bg-slate-100' : ''}`
    : `${nested ? 'ml-4' : ''} flex items-center gap-3 rounded-2xl px-2.5 py-2 text-sm transition ${
        active
          ? 'bg-violet-50 font-semibold text-violet-700'
          : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
      }`;
  return (
    <Link href={item.href} className={className}>
      <SideNavIcon name={item.icon || 'Squares2X2Icon'} active={active && !item.locked} locked={item.locked} />
      <span className="flex-1 truncate">{item.label}</span>
    </Link>
  );
}

function NavGroup({ item, index }: { item: NavItem; index: number }) {
  const pathname = usePathname() || '';
  if (item.divider) {
    return <div className="mx-2 my-3 border-t border-slate-200" role="separator" />;
  }
  const children = item.children || [];
  const researchActive =
    item.key === 'research'
    && (
      pathname.startsWith('/research/')
      || pathname.startsWith('/youtube/research/')
      || pathname.includes('/research')
      || pathname.startsWith('/youtube/reports')
      || RESEARCH_PLATFORMS.some((platform) => pathname === `/${platform}` || pathname.startsWith(`/${platform}/`))
      || pathname.startsWith('/youtube/videos')
      || pathname.startsWith('/youtube/posts')
    );
  const setupActive = item.key === 'setup' && itemIsActive(pathname, item.href, 'setup');
  const childActive = researchActive || setupActive || children.some((child) => itemIsActive(pathname, child.href, child.key));
  const [open, setOpen] = useState(childActive);

  useEffect(() => {
    if (childActive) setOpen(true);
  }, [childActive]);

  if (!children.length) return <NavLink item={item} index={index} />;

  const active = childActive;
  const rowTone = item.locked
    ? 'text-slate-400 hover:bg-slate-50'
    : active
      ? 'bg-violet-50 font-semibold text-violet-700'
      : 'font-medium text-slate-600 hover:bg-slate-50';

  return (
    <div>
      <div className={`flex items-center rounded-2xl ${rowTone}`}>
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-3 px-2.5 py-2 text-left text-sm"
          onClick={() => setOpen((value) => !value)}
        >
          <SideNavIcon name={item.icon || 'Squares2X2Icon'} active={active && !item.locked} locked={item.locked} />
          <span className="truncate">{item.label}</span>
        </button>
        <button
          type="button"
          className="mr-2 rounded-lg p-1 text-slate-400 hover:text-slate-600"
          aria-label={`Show ${item.label} pages`}
          onClick={() => setOpen((value) => !value)}
        >
          <Icon name={open ? 'ChevronDownIcon' : 'ChevronRightIcon'} size={14} />
        </button>
      </div>
      {open ? (
        <div className="mt-1 space-y-0.5">
          {children.map((child, childIndex) => (
            <NavLink key={`${child.key || child.href}-${childIndex}`} item={child} index={index + childIndex} nested />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function Shell({
  children,
  name,
  email,
  plan,
  role,
  avatarUrl,
  logoUrl,
  companyName,
  nav,
  hookooh,
}: {
  children: React.ReactNode;
  name: string;
  email?: string;
  plan: string;
  role: PlatformRole;
  avatarUrl?: string | null;
  logoUrl?: string | null;
  companyName?: string | null;
  nav: NavItem[];
  hookooh?: boolean;
}) {
  const mark = (
    <span className="flex items-center gap-2.5">
      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-violet-600 text-sm font-black text-white">
        {(companyName || APP_NAME).charAt(0)}
      </span>
      <span className="font-bricolage text-lg font-bold tracking-tight text-slate-900">{companyName || APP_NAME}</span>
    </span>
  );

  return (
    <div className="min-h-screen bg-[#F4F5F7]">
      <aside className="fixed inset-y-0 left-0 z-50 hidden w-[240px] overflow-y-auto border-r border-slate-200 bg-white px-3 py-5 lg:block">
        <Link href={homePathForRole(role)} className="flex items-center px-2">
          {logoUrl ? (
            <SafeImage
              src={logoUrl}
              alt={companyName || APP_NAME}
              className="h-11 w-auto max-w-[180px] object-contain object-left"
              fallback={mark}
              priority
            />
          ) : (
            mark
          )}
        </Link>
        <nav className="mt-8 space-y-1.5">
          {nav.map((item, index) => (
            <NavGroup key={`${item.key || item.href}-${item.locked ? 'missing' : 'on'}-${index}`} item={item} index={index} />
          ))}
        </nav>
      </aside>

      <header className="fixed inset-x-0 top-0 z-[60] flex h-16 items-center justify-end gap-2.5 border-b border-slate-100 bg-white/95 px-4 text-sm backdrop-blur sm:px-6 lg:left-[240px] lg:px-8">
        {role !== 'SUPER_ADMIN' && plan ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-violet-600 px-3 py-1 text-xs font-semibold text-white shadow-sm">
            {plan}
          </span>
        ) : null}
        <AppHeaderActions name={name} email={email} avatarUrl={avatarUrl} role={role} />
      </header>

      <div className="pt-16 lg:pl-[240px]">
        <nav className="flex gap-2 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2 lg:hidden">
          {nav
            .filter((item) => !item.divider)
            .flatMap((item) => (item.children?.length ? [item, ...item.children] : [item]))
            .map((item, index) => (
              <NavLink key={`${item.key || item.href}-m-${index}`} item={item} index={index} />
            ))}
        </nav>
        <main className={`px-4 pt-6 sm:px-6 lg:px-8 ${hookooh ? 'pb-28' : 'pb-8'}`}>{children}</main>
      </div>
      {hookooh ? <HookoohWidget /> : null}
    </div>
  );
}
