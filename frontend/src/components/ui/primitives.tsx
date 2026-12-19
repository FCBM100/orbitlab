import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

/* Card */
export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('panel', className)} {...props} />;
}
export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('panel-header', className)} {...props} />;
}
export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn('text-[15px] font-semibold tracking-[-0.01em] text-ink', className)} {...props} />;
}
export function CardDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('mt-1 text-[13px] leading-relaxed text-muted', className)} {...props} />;
}
export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-5', className)} {...props} />;
}
export function CardFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-wrap items-center gap-2 border-t border-line px-5 py-3.5', className)} {...props} />;
}

/* Badge */
const badgeVariants = cva(
  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-[10.5px] font-medium uppercase tracking-[0.1em]',
  {
    variants: {
      tone: {
        accent: 'border-accent/30 bg-accent/10 text-accent',
        muted: 'border-line bg-panel-2 text-muted',
        outline: 'border-line-strong bg-transparent text-muted',
        body1: 'border-body1/30 bg-body1/10 text-body1',
        body2: 'border-body2/30 bg-body2/10 text-body2',
        com: 'border-com/30 bg-com/10 text-com',
        warn: 'border-warn/30 bg-warn/10 text-warn',
        danger: 'border-danger/30 bg-danger/10 text-danger',
        ok: 'border-ok/30 bg-ok/10 text-ok',
      },
    },
    defaultVariants: { tone: 'muted' },
  },
);
export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}
export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

/* Alert */
const alertStyles = {
  info: 'border-accent/25 bg-accent/[0.07] text-ink',
  warning: 'border-warn/30 bg-warn/[0.07] text-ink',
  danger: 'border-danger/35 bg-danger/[0.08] text-ink',
  offline: 'border-warn/30 bg-warn/[0.07] text-ink',
} as const;
export interface AlertProps {
  tone?: keyof typeof alertStyles;
  icon?: React.ReactNode;
  title?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}
export function Alert({ tone = 'info', icon, title, className, children }: AlertProps) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex items-start gap-3 rounded-[12px] border px-4 py-3 text-[13px]', alertStyles[tone], className)}
    >
      {icon ? <span className="mt-0.5 shrink-0 text-current">{icon}</span> : null}
      <div className="min-w-0 flex-1 leading-relaxed">
        {title ? <div className="font-semibold text-ink">{title}</div> : null}
        <div className={cn(title ? 'mt-0.5 text-muted' : 'text-muted')}>{children}</div>
      </div>
    </div>
  );
}

/* Stat */
export interface StatProps {
  label: string;
  value: React.ReactNode;
  unit?: string;
  hint?: string;
  accent?: string;
  className?: string;
}
const statAccent: Record<string, string> = {
  accent: 'text-accent',
  body1: 'text-body1',
  body2: 'text-body2',
  com: 'text-com',
  warn: 'text-warn',
  danger: 'text-danger',
  plain: 'text-ink',
};
export function Stat({ label, value, unit, hint, accent = 'plain', className }: StatProps) {
  const colorClass = statAccent[accent] ?? `text-[${accent}]`;
  return (
    <div className={cn('panel-sub px-4 py-3.5', className)}>
      <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-faint">{label}</div>
      <div className={cn('mt-1.5 break-words font-mono text-[17px] font-medium leading-snug', colorClass)}>
        {value}
        {unit ? <span className="ml-1.5 font-sans text-[12px] font-normal text-muted">{unit}</span> : null}
      </div>
      {hint ? <div className="mt-1 text-[12px] leading-snug text-muted">{hint}</div> : null}
    </div>
  );
}

/* Spinner & Skeleton */
export function Spinner({ className }: { className?: string }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={cn('inline-block size-4 animate-spin rounded-full border-2 border-line-strong border-t-accent align-middle', className)}
    />
  );
}
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-[10px] bg-panel-2', className)} aria-hidden />;
}

/* Section heading */
export function SectionHeading({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-4', className)}>
      <div className="max-w-3xl">
        {eyebrow ? <div className="eyebrow">{eyebrow}</div> : null}
        <h2 className="mt-1.5 text-[21px] font-semibold tracking-[-0.02em] text-ink sm:text-[23px]">{title}</h2>
        {description ? <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
