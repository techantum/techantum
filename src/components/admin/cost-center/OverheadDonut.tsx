'use client';

import { money } from './ui';

type Slice = { label: string; value: number; color: string };

function polar(cx: number, cy: number, r: number, angle: number) {
  const rad = ((angle - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arc(cx: number, cy: number, r: number, start: number, end: number) {
  const s = polar(cx, cy, r, end);
  const e = polar(cx, cy, r, start);
  const large = end - start <= 180 ? 0 : 1;
  return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 0 ${e.x} ${e.y}`;
}

export default function OverheadDonut({
  total,
  slices,
}: {
  total: number;
  slices: Slice[];
}) {
  const positive = slices.filter((s) => s.value > 0);
  const sum = positive.reduce((acc, s) => acc + s.value, 0) || 1;
  let cursor = 0;
  const paths =
    positive.length === 0
      ? [{ d: arc(70, 70, 48, 0, 359.99), color: '#e2e8f0' }]
      : positive.length === 1
        ? [{ d: arc(70, 70, 48, 0, 359.99), color: positive[0].color }]
        : positive.map((slice) => {
            const sweep = (slice.value / sum) * 360;
            const start = cursor;
            const end = cursor + sweep;
            cursor = end;
            return { d: arc(70, 70, 48, start, end), color: slice.color };
          });

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative h-[148px] w-[148px] shrink-0">
        <svg viewBox="0 0 140 140" className="h-full w-full">
          <circle cx="70" cy="70" r="48" fill="none" stroke="#f1f5f9" strokeWidth="18" />
          {paths.map((p, idx) => (
            <path key={idx} d={p.d} fill="none" stroke={p.color} strokeWidth="18" strokeLinecap="butt" />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Total Cost</p>
          <p className="mt-0.5 text-base font-bold leading-tight text-slate-900">{money(total)}</p>
        </div>
      </div>
      <ul className="w-full space-y-2.5">
        {slices.map((slice) => {
          const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
          return (
            <li key={slice.label} className="flex items-center justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2.5 text-slate-600">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: slice.color }} />
                <span className="truncate">{slice.label}</span>
              </span>
              <span className="shrink-0 tabular-nums text-slate-800">
                <span className="font-semibold">{money(slice.value)}</span>
                <span className="ml-1 text-xs text-slate-400">({pct}%)</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
