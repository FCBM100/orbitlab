import { memo, useMemo } from 'react';
import katex from 'katex';
import { cn } from '../lib/utils';

interface MathTexProps {
  tex: string;
  block?: boolean;
  number?: string;
  className?: string;
}

export const MathTex = memo(function MathTex({ tex, block = false, number, className }: MathTexProps) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, {
        displayMode: block,
        throwOnError: false,
        strict: false,
      });
    } catch {
      return tex;
    }
  }, [tex, block]);

  if (block) {
    return (
      <div
        dir="ltr"
        className={cn(
          'math-display flex items-center justify-between gap-4 overflow-x-auto py-3.5 px-5 rounded-xl bg-[#050a14]/90 border border-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] text-slate-50',
          className,
        )}
      >
        <div className="flex-1 text-center min-w-0" dangerouslySetInnerHTML={{ __html: html }} />
        {number && (
          <span className="shrink-0 font-mono text-[11px] text-sky-300/80 tabular-nums">({number})</span>
        )}
      </div>
    );
  }

  return (
    <span
      dir="ltr"
      className={cn('inline-block align-middle text-slate-50', className)}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
});
