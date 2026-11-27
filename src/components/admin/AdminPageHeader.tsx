import Link from 'next/link';
import Icon from '@/components/ui/AppIcon';

interface AdminPageHeaderProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  kicker?: string;
  backHref?: string;
  backLabel?: string;
}

export default function AdminPageHeader({
  title,
  description,
  action,
  kicker,
  backHref,
  backLabel = 'Back',
}: AdminPageHeaderProps) {
  return (
    <div className="flex w-full items-start justify-between gap-3">
      <div className="min-w-0">
        {kicker ? <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{kicker}</p> : null}
        <h1 className="font-bricolage text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-sm text-slate-500">{description}</p> : null}
      </div>
      {action || backHref ? (
        <div className="flex shrink-0 items-center gap-2">
          {action}
          {backHref ? (
            <Link href={backHref} className="btn-secondary">
              <Icon name="ArrowLeftIcon" size={16} /> {backLabel}
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
