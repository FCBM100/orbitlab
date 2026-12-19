import * as React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface NumberFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  unit?: string;
  invalid?: boolean;
  hint?: string;
  mono?: boolean;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  inputClassName?: string;
  id?: string;
}

export function NumberField({
  label,
  value,
  onChange,
  unit,
  invalid = false,
  hint,
  mono = true,
  placeholder,
  disabled = false,
  className,
  inputClassName,
  id,
}: NumberFieldProps) {
  const inputId = id ?? React.useId();
  return (
    <div className={className}>
      <label htmlFor={inputId} className="field-label">
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          aria-invalid={invalid}
          className={cn('field-input', !mono && 'font-sans', unit && 'pr-14', disabled && 'opacity-60', inputClassName)}
        />
        {unit ? (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center font-mono text-[11px] text-faint">
            {unit}
          </span>
        ) : null}
      </div>
      {hint ? <p className="mt-1 text-[11.5px] leading-snug text-faint">{hint}</p> : null}
    </div>
  );
}

export interface SelectFieldProps {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  className?: string;
  id?: string;
  disabled?: boolean;
}

export function SelectField({ label, value, onChange, options, className, id, disabled }: SelectFieldProps) {
  const selectId = id ?? React.useId();
  return (
    <div className={className}>
      {label ? (
        <label htmlFor={selectId} className="field-label">{label}</label>
      ) : null}
      <div className="relative">
        <select
          id={selectId}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          className="field-select"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value} className="bg-panel text-ink">
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

export function FormSection({
  title,
  icon,
  children,
  className,
  right,
}: {
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  right?: React.ReactNode;
}) {
  return (
    <section className={cn('border-b border-line px-4 py-4 last:border-b-0', className)}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
          {icon ? <span className="text-accent">{icon}</span> : null}
          {title}
        </h3>
        {right}
      </div>
      {children}
    </section>
  );
}

export function ToggleChip({
  active,
  onClick,
  children,
  ariaLabel,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={ariaLabel}
      onClick={onClick}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition-colors [&_svg]:size-3.5',
        active
          ? 'border-accent/40 bg-accent/10 text-accent'
          : 'border-line bg-panel-2 text-muted hover:border-line-strong hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}

export { ChevronDown };
