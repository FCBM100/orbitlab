import * as React from 'react';
import { cn } from '../../lib/utils';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, type, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      type={type}
      className={cn(
        'flex h-10 w-full rounded-[10px] border border-line bg-canvas-2 px-3.5 py-1.5 text-ink placeholder-faint/70 transition-colors focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent disabled:opacity-45 disabled:pointer-events-none',
        className,
      )}
      {...props}
    />
  );
});

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className, ...props },
  ref,
) {
  return (
    <textarea
      ref={ref}
      className={cn(
        'min-h-[100px] flex w-full rounded-[12px] border border-line bg-canvas-2 px-3.5 py-2.5 text-ink placeholder-faint/70 transition-colors focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent disabled:opacity-45 disabled:pointer-events-none',
        className,
      )}
      {...props}
    />
  );
});
