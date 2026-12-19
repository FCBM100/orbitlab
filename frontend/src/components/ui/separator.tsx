import * as React from 'react';
import { cn } from '../../lib/utils';

export function Separator({ className, ...props }: React.HTMLAttributes<HTMLHRElement>) {
  return (
    <hr
      className={cn('relative mx-0 h-[1px] w-full border-none bg-line my-6', className)}
      {...props}
    />
  );
}
