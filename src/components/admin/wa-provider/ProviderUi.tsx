'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import Icon from '@/components/ui/AppIcon';
import { useClientWorkspace } from './client-workspace-context';

const TONE = {
  violet: { bubble: 'bg-[#efeaff] text-[#6d4aff]', dot: 'bg-[#6d4aff]' },
  green: { bubble: 'bg-emerald-50 text-emerald-600', dot: 'bg-emerald-500' },
  amber: { bubble: 'bg-amber-50 text-amber-600', dot: 'bg-amber-500' },
  rose: { bubble: 'bg-rose-50 text-rose-600', dot: 'bg-rose-500' },
  sky: { bubble: 'bg-sky-50 text-sky-600', dot: 'bg-sky-500' },
  slate: { bubble: 'bg-slate-100 text-slate-500', dot: 'bg-slate-400' },
} as const;

export type WaTone = keyof typeof TONE;

export function ProviderShell({ children }: { children: ReactNode }) {
  const workspace = useClientWorkspace();
  if (workspace) return <div className="space-y-5 pb-8">{children}</div>;
  return <div className="-mx-4 -my-5 min-h-[calc(100vh-4rem)] space-y-5 bg-[#f6f4fb] px-4 py-6 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">{children}</div>;
}

export function WaPage({
  title,
  description,
  icon = 'Squares2X2Icon',
  action,
  crumb,
}: {
  title: string;
  description?: string;
  icon?: string;
  action?: ReactNode;
  crumb?: string;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <nav className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
          <span>Customer Engagement</span>
          <Icon name="ChevronRightIcon" size={12} />
          <Link href="/admin/wa-provider" className="hover:text-[#6d4aff]">
            WhatsApp Business
          </Link>
          <Icon name="ChevronRightIcon" size={12} />
          <span className="font-medium text-slate-600">{crumb || title}</span>
        </nav>
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#efeaff] text-[#6d4aff]">
            <Icon name={icon} size={22} />
          </span>
          <div>
            <h1 className="text-[22px] font-semibold tracking-tight text-slate-900">{title}</h1>
            {description ? <p className="mt-0.5 max-w-2xl text-sm text-slate-500">{description}</p> : null}
          </div>
        </div>
      </div>
      {action ? <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}

export function WaButton({
  children,
  onClick,
  href,
  variant = 'primary',
  type = 'button',
  disabled,
}: {
  children: ReactNode;
  onClick?: () => void;
  href?: string;
  variant?: 'primary' | 'ghost';
  type?: 'button' | 'submit';
  disabled?: boolean;
}) {
  const className =
    variant === 'primary'
      ? 'inline-flex items-center gap-2 rounded-xl bg-[#6d4aff] px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-[#6d4aff]/25 hover:bg-[#5b3cf0] disabled:opacity-60'
      : 'inline-flex items-center gap-2 rounded-xl border border-[#e7e4f2] bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-[#f7f5ff] disabled:opacity-60';
  if (href) {
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={className}>
      {children}
    </button>
  );
}

export function WaStats({
  items,
}: {
  items: { label: string; value: ReactNode; hint?: string; icon: string; tone?: WaTone }[];
}) {
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {items.map((item) => {
        const tone = TONE[item.tone || 'violet'];
        return (
          <div key={item.label} className="rounded-2xl border border-[#ece9f6] bg-white px-4 py-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500">{item.label}</p>
                <p className="mt-1 text-[26px] font-semibold leading-none tracking-tight text-slate-900">{item.value}</p>
                {item.hint ? <p className="mt-2 text-xs font-medium text-emerald-600">{item.hint}</p> : null}
              </div>
              <span className={`flex h-10 w-10 items-center justify-center rounded-2xl ${tone.bubble}`}>
                <Icon name={item.icon} size={20} />
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function WaPanel({
  title,
  description,
  icon,
  action,
  children,
}: {
  title: string;
  description?: string;
  icon?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-[#ece9f6] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="flex flex-col gap-3 border-b border-[#f1eff7] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          {icon ? (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f4f1ff] text-[#6d4aff]">
              <Icon name={icon} size={18} />
            </span>
          ) : null}
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900">{title}</h2>
            {description ? <p className="mt-0.5 text-xs text-slate-500">{description}</p> : null}
          </div>
        </div>
        {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

export function WaSearch({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="relative block min-w-0 flex-1">
      <Icon name="MagnifyingGlassIcon" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder || 'Search'}
        className="h-11 w-full rounded-xl border border-[#e7e4f2] bg-white pl-9 pr-3 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#6d4aff]"
      />
    </label>
  );
}

export function WaSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="flex h-11 items-center gap-2 rounded-xl border border-[#e7e4f2] bg-white px-3 text-sm text-slate-500">
      <span className="shrink-0">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} className="bg-transparent font-medium text-slate-800 outline-none">
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

const PILL: Record<string, string> = {
  green: 'bg-emerald-50 text-emerald-700',
  violet: 'bg-[#f3efff] text-[#6d4aff]',
  amber: 'bg-amber-50 text-amber-700',
  rose: 'bg-rose-50 text-rose-700',
  sky: 'bg-sky-50 text-sky-700',
  slate: 'bg-slate-100 text-slate-600',
};

function pillTone(value: string): keyof typeof PILL {
  if (['HEALTHY', 'ACTIVE', 'APPROVED', 'META_APPROVED', 'GREEN', 'PROCESSED', 'SUCCESS', 'CONNECTED', 'RESOLVED', 'READ', 'DELIVERED', 'COMPLETED', 'VERIFIED'].includes(value)) return 'green';
  if (['SUBSCRIBED', 'WABA_LINKED', 'AUTHORIZED', 'INFORMATION', 'OPEN', 'IN_PROGRESS', 'ONBOARDING'].includes(value)) return 'violet';
  if (['WARNING', 'ATTENTION', 'PENDING', 'YELLOW', 'META_PENDING', 'INTERNAL_REVIEW', 'ACKNOWLEDGED', 'SENT', 'PROCESSING', 'RECEIVED'].includes(value)) return 'amber';
  if (['CRITICAL', 'FAILED', 'REJECTED', 'META_REJECTED', 'RED', 'DISABLED', 'SUSPENDED', 'DISCONNECTED'].includes(value)) return 'rose';
  return 'slate';
}

export function StatusPill({ value }: { value?: string | null }) {
  const key = (value || 'UNKNOWN').toString().toUpperCase();
  const tone = pillTone(key);
  const label = key.replace(/_/g, ' ');
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${PILL[tone]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${tone === 'green' ? 'bg-emerald-500' : tone === 'violet' ? 'bg-[#6d4aff]' : tone === 'amber' ? 'bg-amber-500' : tone === 'rose' ? 'bg-rose-500' : 'bg-slate-400'}`} />
      {label.charAt(0) + label.slice(1).toLowerCase()}
    </span>
  );
}

export function ProviderTable({
  columns,
  rows,
  empty,
  loading,
  error,
}: {
  columns: string[];
  rows: ReactNode[];
  empty?: string;
  loading?: boolean;
  error?: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className="border-b border-[#f1eff7] text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            {columns.map((col) => (
              <th key={col} className="whitespace-nowrap px-3 py-3 font-semibold">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr>
              <td colSpan={columns.length} className="px-3 py-10 text-center text-slate-500">
                Loading…
              </td>
            </tr>
          ) : rows.length ? (
            rows
          ) : (
            <tr>
              <td colSpan={columns.length} className="px-3 py-10 text-center text-slate-500">
                {error || empty || 'No records yet.'}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Td({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <td className={`border-b border-[#f6f4fb] px-3 py-3.5 align-middle text-slate-700 ${className}`}>{children}</td>;
}

export function when(iso?: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

export function whenDate(iso?: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function ProviderLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="font-semibold text-slate-900 hover:text-[#6d4aff]">
      {children}
    </Link>
  );
}

export function WaAvatar({ name }: { name?: string | null }) {
  const label = (name || '?').trim();
  const initials = label
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#efeaff] text-xs font-semibold text-[#6d4aff]">
      {initials || '?'}
    </span>
  );
}

export function RowActions({ href }: { href?: string }) {
  return (
    <div className="flex items-center gap-1 text-slate-400">
      {href ? (
        <Link href={href} className="rounded-lg p-1.5 hover:bg-[#f4f1ff] hover:text-[#6d4aff]" aria-label="View">
          <Icon name="EyeIcon" size={16} />
        </Link>
      ) : (
        <span className="rounded-lg p-1.5">
          <Icon name="EyeIcon" size={16} />
        </span>
      )}
      <span className="rounded-lg p-1.5">
        <Icon name="PencilSquareIcon" size={16} />
      </span>
    </div>
  );
}
