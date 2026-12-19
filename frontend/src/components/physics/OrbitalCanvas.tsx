import { useEffect, useMemo, useRef, useState } from 'react';
import type { SimulationResult, Vec2 } from '../../types';
import { palette } from '../../lib/palette';
import { cn } from '../../lib/utils';

export interface OrbitalCanvasProps {
  result: SimulationResult | null;
  progress: number;
  showTrajectories?: boolean;
  showVectors?: boolean;
  zoom?: number;
  variant?: 'lab' | 'hero';
  className?: string;
}

interface Bounds {
  cx: number;
  cy: number;
  spanX: number;
  spanY: number;
}

function computeBounds(result: SimulationResult): Bounds {
  const series = result.series;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const consider = (point: Vec2) => {
    if (!Number.isFinite(point[0]) || !Number.isFinite(point[1])) return;
    if (point[0] < minX) minX = point[0];
    if (point[0] > maxX) maxX = point[0];
    if (point[1] < minY) minY = point[1];
    if (point[1] > maxY) maxY = point[1];
  };
  for (const point of series.r1) consider(point);
  for (const point of series.r2) consider(point);
  for (const point of series.com) consider(point);
  if (!Number.isFinite(minX)) {
    return { cx: 0, cy: 0, spanX: 1, spanY: 1 };
  }
  const spanX = Math.max(maxX - minX, Math.abs(maxX) * 1e-6, 1e-6);
  const spanY = Math.max(maxY - minY, Math.abs(maxY) * 1e-6, 1e-6);
  return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, spanX, spanY };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function arrow(
  ctx: CanvasRenderingContext2D,
  from: [number, number],
  dx: number,
  dy: number,
  color: string,
  width: number,
  head = 7,
): void {
  const length = Math.hypot(dx, dy);
  if (length < 0.5) return;
  const ux = dx / length;
  const uy = dy / length;
  const tipX = from[0] + dx;
  const tipY = from[1] + dy;
  const baseX = tipX - ux * head;
  const baseY = tipY - uy * head;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(from[0], from[1]);
  ctx.lineTo(baseX, baseY);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(baseX - uy * head * 0.55, baseY + ux * head * 0.55);
  ctx.lineTo(baseX + uy * head * 0.55, baseY - ux * head * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function OrbitalCanvas({
  result,
  progress,
  showTrajectories = true,
  showVectors = true,
  zoom = 1,
  variant = 'lab',
  className,
}: OrbitalCanvasProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const width = Math.max(1, Math.floor(entry.contentRect.width));
      const height = Math.max(1, Math.floor(entry.contentRect.height));
      setSize((previous) => (previous.width === width && previous.height === height ? previous : { width, height }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const bounds = useMemo(() => (result ? computeBounds(result) : null), [result]);

  const stars = useMemo(() => {
    const random = mulberry32(20261218);
    return Array.from({ length: 150 }, () => ({
      x: random(),
      y: random(),
      r: 0.35 + random() * 1.05,
      a: 0.12 + random() * 0.4,
    }));
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width === 0 || size.height === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(size.width * dpr);
    canvas.height = Math.floor(size.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = size.width;
    const h = size.height;
    const hero = variant === 'hero';

    const backdrop = ctx.createRadialGradient(w * 0.52, h * 0.46, 8, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
    backdrop.addColorStop(0, '#0b1a2e');
    backdrop.addColorStop(0.55, '#071120');
    backdrop.addColorStop(1, '#040912');
    ctx.fillStyle = backdrop;
    ctx.fillRect(0, 0, w, h);

    for (const star of stars) {
      ctx.beginPath();
      ctx.fillStyle = `rgba(190, 220, 245, ${star.a})`;
      ctx.arc(star.x * w, star.y * h, star.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!result || !bounds) {
      ctx.strokeStyle = 'rgba(42, 65, 96, 0.35)';
      ctx.lineWidth = 1;
      const gap = 48;
      for (let x = (w / 2) % gap; x < w; x += gap) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = (h / 2) % gap; y < h; y += gap) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(147, 168, 196, 0.75)';
      ctx.font = '500 13px "Fira Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('No simulation loaded', w / 2, h / 2 - 4);
      ctx.fillStyle = 'rgba(100, 123, 155, 0.9)';
      ctx.font = '400 12px "Fira Sans", sans-serif';
      ctx.fillText('Choose a preset and press Start to compute a trajectory', w / 2, h / 2 + 16);
      return;
    }

    const usableW = w * (hero ? 0.78 : 0.86);
    const usableH = h * (hero ? 0.78 : 0.82);
    const scale = Math.min(usableW / bounds.spanX, usableH / bounds.spanY) * zoom;
    const toScreen = (point: Vec2): [number, number] => [
      w / 2 + (point[0] - bounds.cx) * scale,
      h / 2 - (point[1] - bounds.cy) * scale,
    ];
    const series = result.series;
    const total = series.time.length;
    const clamped = Math.min(Math.max(progress, 0), Math.max(total - 1, 0));
    const i0 = Math.floor(clamped);
    const i1 = Math.min(i0 + 1, total - 1);
    const f = clamped - i0;
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    const lerpVec = (a: Vec2, b: Vec2, t: number): Vec2 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
    const state = {
      index: i0,
      progress: clamped,
      time: lerp(series.time[i0], series.time[i1], f),
      r1: lerpVec(series.r1[i0], series.r1[i1], f),
      r2: lerpVec(series.r2[i0], series.r2[i1], f),
      v1: lerpVec(series.v1[i0], series.v1[i1], f),
      v2: lerpVec(series.v2[i0], series.v2[i1], f),
      com: lerpVec(series.com[i0], series.com[i1], f),
      relative: lerpVec(series.relative[i0], series.relative[i1], f),
      separation: lerp(series.separation[i0], series.separation[i1], f),
      relativeSpeed: lerp(series.relativeSpeed[i0], series.relativeSpeed[i1], f),
      force: lerp(series.force[i0], series.force[i1], f),
      energy: lerp(series.energy[i0], series.energy[i1], f),
      angularMomentum: lerp(series.angularMomentum[i0], series.angularMomentum[i1], f),
    };

    if (!hero) {
      const gap = 54;
      ctx.strokeStyle = 'rgba(42, 65, 96, 0.22)';
      ctx.lineWidth = 1;
      const offsetX = ((w / 2) % gap + gap) % gap;
      const offsetY = ((h / 2) % gap + gap) % gap;
      for (let x = offsetX; x < w; x += gap) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = offsetY; y < h; y += gap) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(147, 168, 196, 0.16)';
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const drawTrail = (points: Vec2[], color: string, width: number, alpha: number, limit: number) => {
      const count = Math.min(points.length, Math.floor(limit) + 1);
      if (count < 2) return;
      const stride = Math.max(1, Math.floor(count / 650));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      const first = toScreen(points[0]);
      ctx.moveTo(first[0], first[1]);
      for (let i = stride; i < count; i += stride) {
        const point = toScreen(points[i]);
        ctx.lineTo(point[0], point[1]);
      }
      const tail = toScreen(points[Math.min(count - 1, points.length - 1)]);
      ctx.lineTo(tail[0], tail[1]);
      ctx.stroke();
      ctx.restore();
    };

    if (showTrajectories) {
      drawTrail(series.com, palette.com, 1.2, 0.4, progress * total);
      drawTrail(series.r1, palette.body1, 1.6, 0.92, progress * total);
      drawTrail(series.r2, palette.body2, 1.6, 0.92, progress * total);
      drawTrail(series.r1, palette.body1, 6, 0.08, progress * total);
      drawTrail(series.r2, palette.body2, 6, 0.08, progress * total);
    }

    const p1 = toScreen(state.r1);
    const p2 = toScreen(state.r2);
    const pc = toScreen(state.com);

    ctx.save();
    ctx.strokeStyle = 'rgba(147, 168, 196, 0.36)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(p1[0], p1[1]);
    ctx.lineTo(p2[0], p2[1]);
    ctx.stroke();
    ctx.restore();

    if (showVectors && !hero) {
      const vmax = Math.max(Math.hypot(state.v1[0], state.v1[1]), Math.hypot(state.v2[0], state.v2[1]), 1e-30);
      const v1Len = 14 + 44 * (Math.hypot(state.v1[0], state.v1[1]) / vmax);
      const v2Len = 14 + 44 * (Math.hypot(state.v2[0], state.v2[1]) / vmax);
      const n1 = Math.hypot(state.v1[0], state.v1[1]) || 1;
      const n2 = Math.hypot(state.v2[0], state.v2[1]) || 1;
      arrow(ctx, p1, (state.v1[0] / n1) * v1Len, (-state.v1[1] / n1) * v1Len, palette.body1, 2);
      arrow(ctx, p2, (state.v2[0] / n2) * v2Len, (-state.v2[1] / n2) * v2Len, palette.body2, 2);

      const fdx = p2[0] - p1[0];
      const fdy = p2[1] - p1[1];
      const flen = Math.hypot(fdx, fdy) || 1;
      const f = 38;
      arrow(ctx, p1, (fdx / flen) * f, (fdy / flen) * f, palette.accent, 1.6, 6);
      arrow(ctx, p2, (-fdx / flen) * f, (-fdy / flen) * f, palette.accent, 1.6, 6);
    }

    const drawBody = (point: [number, number], color: string, radius: number, label: string) => {
      const glow = ctx.createRadialGradient(point[0], point[1], 1, point[0], point[1], radius * 4.2);
      glow.addColorStop(0, `${color}99`);
      glow.addColorStop(1, `${color}00`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(point[0], point[1], radius * 4.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.fillStyle = color;
      ctx.arc(point[0], point[1], radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#ffffffcc';
      ctx.stroke();

      if (!hero) {
        ctx.font = '600 12px "Fira Code", monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = color;
        ctx.fillText(label, point[0] + radius + 6, point[1] - radius - 4);
      }
    };

    const radius1 = hero ? 5.5 : 6.5;
    const radius2 = hero ? 4.8 : 5.5;
    drawBody(p1, palette.body1, radius1, 'm₁');
    drawBody(p2, palette.body2, radius2, 'm₂');

    ctx.save();
    ctx.strokeStyle = palette.com;
    ctx.fillStyle = palette.com;
    ctx.lineWidth = 1.6;
    const cs = hero ? 5 : 6;
    ctx.beginPath();
    ctx.arc(pc[0], pc[1], cs * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(pc[0] - cs, pc[1]);
    ctx.lineTo(pc[0] + cs, pc[1]);
    ctx.moveTo(pc[0], pc[1] - cs);
    ctx.lineTo(pc[0], pc[1] + cs);
    ctx.stroke();
    if (!hero) {
      ctx.font = '600 11px "Fira Code", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('COM', pc[0] + cs + 5, pc[1] - cs - 2);
    }
    ctx.restore();

    if (!hero) {
      ctx.font = '500 11px "Fira Code", monospace';
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(147, 168, 196, 0.8)';
      ctx.fillText(`sample ${state.index + 1} / ${total}`, w - 12, h - 10);
    }
  }, [result, progress, size, zoom, showTrajectories, showVectors, variant, bounds, stars]);

  return (
    <div ref={wrapRef} className={cn('relative h-full w-full overflow-hidden', className)}>
      <canvas ref={canvasRef} className="block h-full w-full" aria-label="Two-body orbital visualization" role="img" />
    </div>
  );
}
