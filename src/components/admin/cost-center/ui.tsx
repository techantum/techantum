'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import Icon from '@/components/ui/AppIcon';
import { STATUS_LABELS } from '@/lib/cost-center/types';
import { formatMoney, formatPct } from '@/lib/cost-center/calculate';

export function CcShell({ children }: { children: ReactNode }) {
  return <div className="w-full space-y-5">{children}</div>;
}

export function CcBreadcrumb({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
      {items.map((item, index) => (
        <span key={`${item.label}-${index}`} className="inline-flex items-center gap-1.5">
          {index > 0 ? <Icon name="ChevronRightIcon" size={12} className="text-slate-300" /> : null}
          {item.href ? (
            <Link href={item.href} className="hover:text-secondary">
              {item.label}
            </Link>
          ) : (
            <span className="font-medium text-slate-600">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function CcBadge({ value }: { value?: string | number | null }) {
  const raw = String(value ?? '');
  const v = raw.toLowerCase();
  const green = ['approved', 'converted', 'active', 'ok', 'synced'].includes(v);
  const amber = ['estimated', 'draft', 'pending'].includes(v);
  const red = ['archived', 'inactive', 'cancelled', 'rejected'].includes(v);
  const tone = green
    ? 'bg-emerald-50 text-emerald-700'
    : amber
      ? 'bg-amber-50 text-amber-700'
      : red
        ? 'bg-rose-50 text-rose-700'
        : 'bg-secondary/10 text-secondary';
  if (!raw) return <span className="text-slate-400">—</span>;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${tone}`}>
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          green ? 'bg-emerald-500' : amber ? 'bg-amber-500' : red ? 'bg-rose-500' : 'bg-secondary'
        }`}
      />
      {STATUS_LABELS[v] || raw.replaceAll('_', ' ')}
    </span>
  );
}

export function Stat({
  label,
  value,
  hint,
  href,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  href?: string;
}) {
  const body = (
    <div
      className={`rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm ${
        href ? 'transition hover:border-secondary/40' : ''
      }`}
    >
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p>
      {hint ? <p className="text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export function Panel({
  title,
  action,
  children,
  step,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  step?: number;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
        <h2 className="flex items-center gap-2.5 text-sm font-semibold text-slate-800">
          {step != null ? (
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-secondary text-[11px] font-bold text-white">
              {step}
            </span>
          ) : null}
          {title}
        </h2>
        {action}
      </div>
      <div className="overflow-x-auto">{children}</div>
    </section>
  );
}

export function Th({ children }: { children?: ReactNode }) {
  return (
    <th className="border-b border-slate-100 bg-slate-50/80 px-3 py-2.5 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-400">
      {children}
    </th>
  );
}

export function Td({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <td className={`whitespace-nowrap border-b border-slate-100 px-3 py-2.5 text-sm text-slate-700 ${className}`}>{children}</td>;
}

export const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-secondary focus:ring-2 focus:ring-secondary/15';

export function Field({
  label,
  children,
  hint,
  icon,
  required,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  icon?: string;
  required?: boolean;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
        {icon ? <Icon name={icon} size={14} className="text-slate-400" /> : null}
        {label}
        {required ? <span className="text-rose-500">*</span> : null}
      </span>
      {children}
      {hint ? <span className="block text-[11px] text-slate-400">{hint}</span> : null}
    </label>
  );
}

export function money(value: unknown) {
  return formatMoney(value);
}

export function pct(value: unknown) {
  return formatPct(value);
}

export function SummaryRow({ label, value, emphasize }: { label: string; value: ReactNode; emphasize?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-3 text-sm ${emphasize ? 'font-semibold text-slate-900' : ''}`}>
      <span className={emphasize ? 'text-slate-700' : 'text-slate-500'}>{label}</span>
      <span className={emphasize ? 'text-slate-900' : 'font-semibold text-slate-800'}>{value}</span>
    </div>
  );
}
