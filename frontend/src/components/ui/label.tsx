import * as React from 'react';
import { cn } from '../../lib/utils';

export interface LabelProps
  extends Omit<React.HTMLAttributes<HTMLLabelElement>, 'htmlFor'> {
  htmlFor?: string;
}

export const Label = React.forwardRef<HTMLLabelElement, LabelProps>(function Label(
  { className, htmlFor, ...props },
  ref,
) {
  return (
    <label
      ref={ref}
      className={cn(
        'inline-flex items-start gap-1 text-[12.5px] font-medium text-ink-soft mb-1.5',
        className,
      )}
      htmlFor={htmlFor}
      {...props}
    />
  );
});
