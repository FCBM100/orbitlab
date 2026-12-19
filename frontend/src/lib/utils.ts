import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatSi(value: number, decimals = 3): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs < 1e-3) return value.toExponential(decimals);
  if (abs >= 1e6) return (value / 1e6).toFixed(decimals) + ' M';
  if (abs >= 1e3) return (value / 1e3).toFixed(decimals) + ' k';
  return value.toFixed(decimals);
}

export function formatMassUnit(unit: string): string {
  const map: Record<string, string> = { kg: 'kg', g: 'g', earth: 'M⊕', solar: 'M☉' };
  return map[unit] ?? unit;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
