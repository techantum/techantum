'use client';

import Icon from '@/components/ui/AppIcon';

const INDUSTRY_META: Record<string, { icon: string; wrap: string; iconTone: string }> = {
  Advertising: { icon: 'MegaphoneIcon', wrap: 'bg-violet-100', iconTone: 'text-violet-600' },
  Marketing: { icon: 'MegaphoneIcon', wrap: 'bg-fuchsia-100', iconTone: 'text-fuchsia-600' },
  Healthcare: { icon: 'PlusCircleIcon', wrap: 'bg-rose-100', iconTone: 'text-rose-600' },
  Health: { icon: 'HeartIcon', wrap: 'bg-rose-100', iconTone: 'text-rose-600' },
  Education: { icon: 'AcademicCapIcon', wrap: 'bg-violet-100', iconTone: 'text-violet-600' },
  'Real Estate': { icon: 'HomeIcon', wrap: 'bg-orange-100', iconTone: 'text-orange-600' },
  Food: { icon: 'CakeIcon', wrap: 'bg-rose-100', iconTone: 'text-rose-500' },
  'Food & Beverage': { icon: 'CakeIcon', wrap: 'bg-rose-100', iconTone: 'text-rose-500' },
  Technology: { icon: 'ComputerDesktopIcon', wrap: 'bg-violet-100', iconTone: 'text-violet-600' },
  'IT / Telecom': { icon: 'ChartBarIcon', wrap: 'bg-violet-100', iconTone: 'text-violet-600' },
  Telecom: { icon: 'SignalIcon', wrap: 'bg-indigo-100', iconTone: 'text-indigo-600' },
  Finance: { icon: 'BanknotesIcon', wrap: 'bg-amber-100', iconTone: 'text-amber-600' },
  Entertainment: { icon: 'FilmIcon', wrap: 'bg-pink-100', iconTone: 'text-pink-600' },
  Fitness: { icon: 'BoltIcon', wrap: 'bg-lime-100', iconTone: 'text-lime-600' },
  Gaming: { icon: 'PuzzlePieceIcon', wrap: 'bg-purple-100', iconTone: 'text-purple-600' },
  Beauty: { icon: 'SparklesIcon', wrap: 'bg-pink-100', iconTone: 'text-pink-500' },
  Music: { icon: 'MusicalNoteIcon', wrap: 'bg-cyan-100', iconTone: 'text-cyan-600' },
  News: { icon: 'NewspaperIcon', wrap: 'bg-slate-100', iconTone: 'text-slate-600' },
  Travel: { icon: 'GlobeAltIcon', wrap: 'bg-teal-100', iconTone: 'text-teal-600' },
  Other: { icon: 'BriefcaseIcon', wrap: 'bg-slate-100', iconTone: 'text-slate-500' },
};

function metaFor(industry: string) {
  if (INDUSTRY_META[industry]) return INDUSTRY_META[industry];
  const key = Object.keys(INDUSTRY_META).find((item) => industry.toLowerCase().includes(item.toLowerCase()));
  return key ? INDUSTRY_META[key] : { icon: 'BriefcaseIcon', wrap: 'bg-violet-50', iconTone: 'text-violet-600' };
}

export default function IndustryBadge({ industry }: { industry?: string | null }) {
  if (!industry) return <span className="text-xs text-slate-400">—</span>;
  const meta = metaFor(industry);
  return (
    <span className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700">
      <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${meta.wrap}`}>
        <Icon name={meta.icon} size={18} className={meta.iconTone} />
      </span>
      {industry}
    </span>
  );
}
