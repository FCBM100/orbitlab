import katex from 'katex';
import { cn } from '../../lib/utils';

interface MathProps {
  formula: string;
  display?: boolean;
  className?: string;
}

export function Math({ formula, display = false, className }: MathProps) {
  let html = '';
  try {
    html = katex.renderToString(formula, {
      throwOnError: false,
      displayMode: display,
    });
  } catch {
    html = `<span class="text-danger">${formula}</span>`;
  }
  return (
    <div
      className={cn('overflow-x-auto my-4', className)}
      style={{ minHeight: display ? 48 : 24 }}
    >
      <span dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
