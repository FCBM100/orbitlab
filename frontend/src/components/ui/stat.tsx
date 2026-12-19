import * as React from 'react';
import { cn } from '../../lib/utils';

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
  ok: 'text-ok',
  plain: 'text-ink',
};

export function Stat({ label, value, unit, hint, accent = 'plain', className }: StatProps) {
  const colorClass = statAccent[accent] ?? `text-[${accent}]`;
  return (
    <div className={cn('px-4 py-3.5 rounded-[14px] bg-raised border border-line/50', className)}>
      <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">{label}</div>
      <div className={cn('mt-1 break-words font-mono text-[18px] font-medium leading-snug', colorClass)}>
        {value}
        {unit ? <span className="ml-1.5 font-sans text-[12px] font-normal text-muted">{unit}</span> : null}
      </div>
      {hint ? <div className="mt-1 text-[12px] leading-snug text-muted">{hint}</div> : null}
    </div>
  );
}
