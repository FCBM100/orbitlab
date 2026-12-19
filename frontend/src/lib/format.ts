/** Formatting, export and clipboard helpers shared across ORBITLAB pages. */

const SUPERSCRIPTS: Record<string, string> = {
  '-': '⁻',
  '+': '',
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
}

export const DASH = '—'

export function superscript(value: number | string): string {
  return String(value)
    .split('')
    .map((char) => SUPERSCRIPTS[char] ?? char)
    .join('')
}

export function sci(value: number | null | undefined, digits = 4): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return DASH
  if (value === 0) return '0'
  const [mantissa, exponent] = value.toExponential(digits).split('e')
  return `${mantissa} × 10${superscript(Number(exponent))}`
}

export function trimNumber(value: number, decimals = 4): string {
  if (!Number.isFinite(value)) return DASH
  const fixed = value.toFixed(decimals)
  return fixed.includes('.') ? fixed.replace(/\.?0+$/, '') : fixed
}

export function fmtNum(value: number | null | undefined, digits = 4): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return DASH
  const abs = Math.abs(value)
  if (abs === 0) return '0'
  if (abs >= 1e5 || abs < 1e-3) return sci(value, digits)
  return trimNumber(value, Math.max(2, digits))
}

export function fmtTableValue(value: unknown): string {
  if (value === null || value === undefined) return DASH
  if (typeof value === 'number') {
    if (Number.isInteger(value)) return String(value)
    return fmtNum(value, 4)
  }
  return String(value)
}

export function fmtPercent(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return DASH
  return `${trimNumber(value * 100, digits)}%`
}

const YEAR_SECONDS = 365.25 * 86400

export function fmtDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return DASH
  const abs = Math.abs(seconds)
  if (abs === 0) return '0 s'
  if (abs >= YEAR_SECONDS) return `${trimNumber(seconds / YEAR_SECONDS, 3)} yr`
  if (abs >= 86400) return `${trimNumber(seconds / 86400, 3)} d`
  if (abs >= 3600) return `${trimNumber(seconds / 3600, 3)} h`
  if (abs >= 60) return `${trimNumber(seconds / 60, 3)} min`
  return `${trimNumber(seconds, 3)} s`
}

export function fmtVec(vector: readonly [number, number] | null | undefined, digits = 4): string {
  if (!vector) return DASH
  return `(${fmtNum(vector[0], digits)}, ${fmtNum(vector[1], digits)})`
}

export function fmtBytesPerSecond(value: number | null | undefined, digits = 4): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return DASH
  return `${fmtNum(value, digits)} m/s`
}

export function fmtSolver(id: string): string {
  const map: Record<string, string> = {
    euler: 'Explicit Euler',
    verlet: 'Velocity Verlet',
    rk4: 'Runge–Kutta 4',
    dop853: 'DOP853',
  }
  return map[id] ?? id
}

export function fmtClassification(value: string | null | undefined): string {
  if (!value) return DASH
  const map: Record<string, string> = {
    circular: 'Circular',
    elliptical: 'Elliptical',
    parabolic: 'Parabolic',
    hyperbolic: 'Hyperbolic',
    collision: 'Collision',
  }
  return map[value.toLowerCase()] ?? value
}

export function timestampSlug(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
}

export function downloadBlob(filename: string, content: BlobPart, mime: string): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export function downloadText(filename: string, text: string, mime = 'text/plain;charset=utf-8'): void {
  downloadBlob(filename, text, mime)
}

export function downloadJson(filename: string, payload: unknown): void {
  downloadText(filename, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8')
}

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
  const text = String(value)
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function toCSV(columns: string[], rows: Array<Record<string, unknown>>, keys?: string[]): string {
  const header = columns.map(csvCell).join(',')
  const fieldKeys = keys ?? columns
  const lines = rows.map((row) => fieldKeys.map((key) => csvCell(row[key])).join(','))
  return `${[header, ...lines].join('\n')}\n`
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  } catch {
    return false
  }
}
