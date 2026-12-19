/** ORBITLAB shared color palette (dark scientific theme) */

export const palette = {
  canvas: '#030710',
  canvas2: '#071120',
  panel: '#0a1322',
  panel2: '#0f1b2e',
  raised: '#142238',
  line: '#1c2d45',
  lineStrong: '#2a4160',
  ink: '#e8f0fa',
  muted: '#93a8c4',
  faint: '#647b9b',

  accent: '#22d3ee',
  body1: '#fb923c',
  body2: '#a78bfa',
  com: '#34d399',
  ok: '#34d399',
  warn: '#fbbf24',
  danger: '#f87171',
} as const

export const solverColors = {
  euler: '#ff6b6b',
  verlet: '#ffd166',
  rk4: '#22d3ee',
  dop853: '#6ee7b7',
} as const

export const solverLabels = {
  euler: 'Explicit Euler',
  verlet: 'Velocity Verlet',
  rk4: 'Runge–Kutta 4',
  dop853: 'DOP853 (adaptive)',
} as const

export const solverOrder = ['euler', 'verlet', 'rk4', 'dop853'] as const
