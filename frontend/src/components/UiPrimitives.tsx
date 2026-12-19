import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { cn } from '../lib/utils';

export function SectionHeading({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col md:flex-row md:items-end justify-between gap-5 mb-8', className)}>
      <div className="max-w-3xl">
        {eyebrow && (
          <p className="text-xs font-semibold tracking-wide text-sky-400 mb-2">{eyebrow}</p>
        )}
        <h1 className="text-2xl sm:text-3xl md:text-[34px] font-bold text-slate-50 leading-tight print:text-slate-900">
          {title}
        </h1>
        {description && (
          <p className="text-sm md:text-[15px] text-slate-400 mt-2.5 leading-relaxed print:text-slate-600">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="no-print flex items-center gap-2 shrink-0 flex-wrap">{actions}</div>}
    </div>
  );
}

export function MetricItem({
  label,
  value,
  unit,
  hint,
  accent = 'default',
  className,
}: {
  label: string;
  value: string;
  unit?: string;
  hint?: string;
  accent?: 'cyan' | 'amber' | 'emerald' | 'violet' | 'rose' | 'default';
  className?: string;
}) {
  const accentClass =
    accent === 'cyan'
      ? 'text-sky-300'
      : accent === 'amber'
        ? 'text-amber-300'
        : accent === 'emerald'
          ? 'text-teal-300'
          : accent === 'violet'
            ? 'text-violet-300'
            : accent === 'rose'
              ? 'text-rose-300'
              : 'text-slate-50';

  return (
    <div
      className={cn(
        'obs-card rounded-xl py-3.5 px-4 print:border-slate-300 print:bg-white',
        className,
      )}
    >
      <div className="text-[11.5px] text-slate-400 mb-1.5 leading-snug print:text-slate-600">{label}</div>
      <div dir="ltr" className="flex items-baseline gap-1.5 justify-end flex-wrap">
        <span className={cn('font-mono tabular-nums text-[17px] md:text-lg font-semibold print:text-slate-900', accentClass)}>
          {value}
        </span>
        {unit && <span className="font-mono text-[10.5px] text-slate-400">{unit}</span>}
      </div>
      {hint && <div className="text-[11px] text-slate-500 mt-1.5 leading-snug">{hint}</div>}
    </div>
  );
}

export function AlertBox({
  message,
  title = 'حدث خطأ في الطلب',
  onRetry,
  className,
}: {
  message: string;
  title?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        'rounded-xl border border-rose-500/30 bg-rose-950/30 px-5 py-4 flex items-start justify-between gap-4',
        className,
      )}
    >
      <div className="flex items-start gap-3 min-w-0">
        <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
        <div className="min-w-0">
          <div className="text-sm font-semibold text-rose-200">{title}</div>
          <p className="text-xs text-rose-200/80 mt-1 leading-relaxed">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 whitespace-nowrap px-3 py-1.5 rounded-lg text-xs font-medium text-rose-100 border border-rose-400/35 hover:bg-rose-500/20 transition-colors cursor-pointer"
        >
          إعادة المحاولة
        </button>
      )}
    </div>
  );
}

export function SuccessBanner({ message, className }: { message: string; className?: string }) {
  return (
    <div
      role="status"
      className={cn(
        'rounded-xl border border-teal-500/25 bg-teal-950/25 px-4 py-2.5 flex items-center gap-2.5 text-xs text-teal-200',
        className,
      )}
    >
      <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

export function LoadingState({
  label = 'جارٍ الحساب عبر محرك الفيزياء...',
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div className={cn('obs-card rounded-2xl px-6 py-14 flex flex-col items-center justify-center gap-3 text-slate-300', className)}>
      <Loader2 className="w-5 h-5 animate-spin text-sky-400" />
      <p className="text-sm text-slate-400">{label}</p>
    </div>
  );
}
