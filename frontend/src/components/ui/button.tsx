import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-[10px] font-medium transition-all duration-150 disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:translate-y-[1px] [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary:
          'bg-accent text-[#0a0e16] shadow-[0_10px_26px_-10px_rgba(217,119,6,0.35)] hover:bg-accent-hover hover:shadow-accent hover:-translate-y-[1px]',
        secondary:
          'border border-line bg-panel text-ink hover:border-accent/45 hover:bg-panel-2 hover:-translate-y-[1px]',
        outline:
          'border border-line bg-transparent text-ink hover:border-line-strong hover:bg-raised',
        ghost:
          'text-muted hover:bg-panel-2 hover:text-ink',
        danger:
          'border border-danger/35 bg-danger/10 text-danger hover:border-danger/60 hover:bg-danger/15',
        subtle:
          'bg-accent-soft text-accent hover:bg-accent/20',
      },
      size: {
        sm: 'h-8 px-3 text-[12.5px] [&_svg]:size-3.5',
        md: 'h-10 px-4 text-[13.5px] [&_svg]:size-4',
        lg: 'h-11 px-5 text-[14px] [&_svg]:size-4',
        icon: 'h-9 w-9 [&_svg]:size-4',
        'icon-sm': 'h-8 w-8 [&_svg]:size-3.5',
      },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, loading = false, disabled, children, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <span className="size-4 shrink-0 border-current border-solid border-top rounded-full animate-spin" aria-hidden />
      ) : null}
      {children}
    </button>
  );
});

export { buttonVariants };
