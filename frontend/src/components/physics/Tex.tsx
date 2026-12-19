import { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { cn } from '../../lib/utils';

export interface TexProps {
  children: string;
  display?: boolean;
  className?: string;
}

/** Render a LaTeX string with KaTeX. Only static, trusted strings are passed. */
export function Tex({ children, display = false, className }: TexProps) {
  const html = useMemo(
    () =>
      katex.renderToString(children, {
        displayMode: display,
        throwOnError: false,
        strict: 'ignore',
        output: 'htmlAndMathml',
      }),
    [children, display],
  );

  if (display) {
    return (
      <div
        className={cn('equation-block overflow-x-auto', className)}
        // KaTeX output is generated locally from constant strings authored in this repo.
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }
  return <span className={cn('inline-block align-baseline', className)} dangerouslySetInnerHTML={{ __html: html }} />;
}
