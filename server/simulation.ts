import { G_SI } from './constants.ts';
import { SOLVER_LABELS, solve } from './integrators.ts';
import { type OrbitalElements, orbitalElements } from './orbital.ts';
import type { Preset, SolverId } from './presets.ts';
import {
  type Vec2,
  accelMagOverDistSq,
  angularMomentum,
  centerOfMass,
  gravitationalAccelerations,
  gravitationalForceMagnitude,
  hypot2,
  kineticEnergy,
  linearMomentum,
  mechanicalEnergy,
  norm2,
  potentialEnergy,
  reducedMass,
  relativeAcceleration,
  relativeAngularMomentum,
  relativePosition,
  relativeVelocity,
  separation,
} from './twobody.ts';

export const MAX_STEPS = 400_000;
export const MIN_STEPS = 20;

export class SimulationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SimulationError';
  }
}

export interface SimulationConfig {
  m1: number;
  m2: number;
  r1: Vec2;
  v1: Vec2;
  r2: Vec2;
  v2: Vec2;
  totalTime: number;
  dt: number;
  solver: SolverId;
  G: number;
  rtol: number;
  atol: number;
  collisionRadius: number;
  sampleLimit: number;
  body1Radius?: number;
  body2Radius?: number;
}

export interface CollisionInfo {
  occurred: boolean;
  radius: number;
  impactTime: number | null;
  impactSeparation: number | null;
  minSeparation: number;
  reason: 'collision_radius_reached' | 'none';
}

export function validateConfig(input: Partial<SimulationConfig> & { m1: number; m2: number }): SimulationConfig {
  const body1Radius = input.body1Radius !== undefined ? Number(input.body1Radius) : 0;
  const body2Radius = input.body2Radius !== undefined ? Number(input.body2Radius) : 0;
  if (!Number.isFinite(body1Radius) || body1Radius < 0 || !Number.isFinite(body2Radius) || body2Radius < 0) {
    throw new SimulationError('Body radii must be finite non-negative numbers.');
  }

  const rawCollisionRadius = Number(input.collisionRadius ?? 0);
  if (!Number.isFinite(rawCollisionRadius) || rawCollisionRadius < 0) {
    throw new SimulationError('The collision radius cannot be negative.');
  }

  const rawSampleLimit = input.sampleLimit !== undefined ? Number(input.sampleLimit) : 1200;
  if (input.sampleLimit !== undefined && (!Number.isFinite(rawSampleLimit) || rawSampleLimit < 2)) {
    throw new SimulationError('sampleLimit must be a finite number >= 2.');
  }

  const cfg: SimulationConfig = {
    m1: Number(input.m1),
    m2: Number(input.m2),
    r1: input.r1 ? [Number(input.r1[0]), Number(input.r1[1])] : [-1, 0],
    v1: input.v1 ? [Number(input.v1[0]), Number(input.v1[1])] : [0, 0],
    r2: input.r2 ? [Number(input.r2[0]), Number(input.r2[1])] : [1, 0],
    v2: input.v2 ? [Number(input.v2[0]), Number(input.v2[1])] : [0, 0],
    totalTime: Number(input.totalTime ?? 1),
    dt: Number(input.dt ?? 1e-3),
    solver: (input.solver ?? 'rk4') as SolverId,
    G: Number(input.G ?? G_SI),
    rtol: Number(input.rtol ?? 1e-10),
    atol: Number(input.atol ?? 1e-12),
    collisionRadius: Math.max(rawCollisionRadius, body1Radius + body2Radius),
    sampleLimit: Math.min(10_000, Math.max(2, Math.round(rawSampleLimit))),
  };
  if (body1Radius > 0) cfg.body1Radius = body1Radius;
  if (body2Radius > 0) cfg.body2Radius = body2Radius;

  if (!Number.isFinite(cfg.m1) || !Number.isFinite(cfg.m2) || cfg.m1 <= 0 || cfg.m2 <= 0) {
    throw new SimulationError('Both masses must be strictly positive.');
  }
  if (!Number.isFinite(cfg.G) || cfg.G <= 0) {
    throw new SimulationError('The gravitational constant must be positive.');
  }
  const M = cfg.m1 + cfg.m2;
  const muG = cfg.G * M;
  if (!Number.isFinite(M) || !Number.isFinite(muG) || muG <= 0) {
    throw new SimulationError('Combined mass or gravitational parameter G*(m1+m2) exceeds IEEE-754 finite range.');
  }
  if (!Number.isFinite(cfg.totalTime) || cfg.totalTime <= 0) {
    throw new SimulationError('The total simulation time must be positive.');
  }
  if (!Number.isFinite(cfg.dt) || cfg.dt <= 0) {
    throw new SimulationError('The time step must be positive.');
  }
  if (cfg.dt >= cfg.totalTime) {
    throw new SimulationError('The time step must be smaller than the total simulation time.');
  }
  const steps = cfg.totalTime / cfg.dt;
  if (!Number.isFinite(steps) || steps < MIN_STEPS) {
    throw new SimulationError(
      `The request produces only ${Number.isFinite(steps) ? steps.toFixed(0) : '0'} steps; use at least ${MIN_STEPS} for a meaningful trajectory.`,
    );
  }
  if (steps > MAX_STEPS) {
    throw new SimulationError(
      `The request produces ${steps.toFixed(0)} steps, above the limit of ${MAX_STEPS}. Increase the time step or reduce the total time.`,
    );
  }
  if (
    !Number.isFinite(cfg.r1[0]) || !Number.isFinite(cfg.r1[1]) ||
    !Number.isFinite(cfg.r2[0]) || !Number.isFinite(cfg.r2[1]) ||
    !Number.isFinite(cfg.v1[0]) || !Number.isFinite(cfg.v1[1]) ||
    !Number.isFinite(cfg.v2[0]) || !Number.isFinite(cfg.v2[1])
  ) {
    throw new SimulationError('All position and velocity components must be finite numbers.');
  }
  if (!Number.isFinite(cfg.rtol) || cfg.rtol <= 0 || !Number.isFinite(cfg.atol) || cfg.atol <= 0) {
    throw new SimulationError('Solver tolerances rtol and atol must be strictly positive.');
  }
  const r0Sep = separation(cfg.r1, cfg.r2);
  if (!Number.isFinite(r0Sep) || r0Sep <= 0) {
    throw new SimulationError('The two bodies cannot start at the same position.');
  }
  if (cfg.collisionRadius > 0 && r0Sep <= cfg.collisionRadius) {
    throw new SimulationError('Initial separation is already less than or equal to the collision radius.');
  }
  const e0 = mechanicalEnergy(cfg.m1, cfg.m2, cfg.r1, cfg.v1, cfg.r2, cfg.v2, cfg.G);
  const l0 = angularMomentum(cfg.m1, cfg.r1, cfg.v1, cfg.m2, cfg.r2, cfg.v2);
  if (!Number.isFinite(e0) || !Number.isFinite(l0)) {
    throw new SimulationError('Initial energy or angular momentum overflows finite IEEE-754 floating-point limits.');
  }
  return cfg;
}

export function configFromPreset(preset: Preset, overrides: Partial<SimulationConfig> = {}): SimulationConfig {
  return validateConfig({
    m1: preset.m1,
    m2: preset.m2,
    r1: preset.r1,
    v1: preset.v1,
    r2: preset.r2,
    v2: preset.v2,
    totalTime: preset.totalTime,
    dt: preset.dt,
    solver: preset.solver,
    G: preset.G,
    ...overrides,
  });
}

function makeTimeGrid(totalTime: number, dt: number): number[] {
  const steps = Math.round(totalTime / dt);
  const grid = new Array<number>(steps + 1);
  for (let i = 0; i <= steps; i++) {
    grid[i] = (totalTime * i) / steps;
  }
  return grid;
}

export function sampleIndices(length: number, limit: number): number[] {
  if (limit >= length) {
    return Array.from({ length }, (_, i) => i);
  }
  const out: number[] = [];
  let prev = -1;
  for (let i = 0; i < limit; i++) {
    const idx = Math.round(((length - 1) * i) / (limit - 1));
    if (idx !== prev) {
      out.push(idx);
      prev = idx;
    }
  }
  return out;
}

function roundNum(x: number, digits = 9): number {
  return Number.isFinite(x) ? Number(x.toPrecision(digits)) : 0;
}

export function roundList1D(values: number[], digits = 9): number[] {
  return values.map((x) => roundNum(x, digits));
}

export function roundList2D(values: Vec2[], digits = 9): Vec2[] {
  return values.map((row) => [roundNum(row[0], digits), roundNum(row[1], digits)]);
}

function computeDrift(values: number[]): number | null {
  const v0 = values[0];
  if (v0 === 0 || !Number.isFinite(v0)) return null;
  let maxAbs = 0;
  for (let i = 0; i < values.length; i++) {
    const d = Math.abs(values[i] - v0);
    if (d > maxAbs) maxAbs = d;
  }
  const drift = maxAbs / Math.abs(v0);
  return Number.isFinite(drift) ? drift : null;
}

function computeMomentumDrift(values: Vec2[], m1: number, v10: Vec2, m2: number, v20: Vec2): number | null {
  if (values.length === 0) return null;
  const p0 = values[0];
  const p0Norm = norm2(p0);
  const charP = m1 * norm2(v10) + m2 * norm2(v20);
  const scale = p0Norm > 1e-12 * charP ? p0Norm : charP;
  if (!Number.isFinite(scale) || scale <= 0) return 0;
  let maxAbs = 0;
  for (let i = 0; i < values.length; i++) {
    const d = Math.hypot(values[i][0] - p0[0], values[i][1] - p0[1]);
    if (d > maxAbs) maxAbs = d;
  }
  const drift = maxAbs / scale;
  return Number.isFinite(drift) ? drift : null;
}

function computeComDrift(
  time: number[],
  r1: Vec2[],
  r2: Vec2[],
  m1: number,
  m2: number,
  v10: Vec2,
  v20: Vec2,
): number | null {
  if (time.length === 0) return null;
  const M = m1 + m2;
  const com0 = centerOfMass(m1, r1[0], m2, r2[0]);
  const vcm: Vec2 = [(m1 * v10[0] + m2 * v20[0]) / M, (m1 * v10[1] + m2 * v20[1]) / M];
  const t0 = time[0];
  const charLen = Math.max(separation(r1[0], r2[0]), 1e-30);
  let maxAbs = 0;
  for (let i = 0; i < time.length; i++) {
    const dt = time[i] - t0;
    const c = centerOfMass(m1, r1[i], m2, r2[i]);
    const ex = com0[0] + vcm[0] * dt;
    const ey = com0[1] + vcm[1] * dt;
    const d = Math.hypot(c[0] - ex, c[1] - ey);
    if (d > maxAbs) maxAbs = d;
  }
  const drift = maxAbs / charLen;
  return Number.isFinite(drift) ? drift : null;
}

export interface TwoBodyResult {
  time: number[];
  r1: Vec2[];
  v1: Vec2[];
  r2: Vec2[];
  v2: Vec2[];
  config: SimulationConfig;
  kineticEnergy: number[];
  potentialEnergy: number[];
  energy: number[];
  angularMomentum: number[];
  linearMomentum: Vec2[];
  terminated: boolean;
  collision: CollisionInfo;
  runtimeMs: number;
  elementsInitial: OrbitalElements;
  elementsFinal: OrbitalElements;
}

export interface ReducedMassResult {
  time: number[];
  r: Vec2[];
  v: Vec2[];
  config: SimulationConfig;
  energy: number[];
  angularMomentum: number[];
  terminated: boolean;
  collision: CollisionInfo;
  runtimeMs: number;
  elementsInitial: OrbitalElements;
  elementsFinal: OrbitalElements;
}

function segmentMinDistanceToOrigin(p: Vec2, c: Vec2): number {
  const dx = c[0] - p[0];
  const dy = c[1] - p[1];
  const dd = dx * dx + dy * dy;
  if (dd <= 0) return Math.hypot(c[0], c[1]);
  const t = Math.min(1, Math.max(0, -(p[0] * dx + p[1] * dy) / dd));
  return Math.hypot(p[0] + t * dx, p[1] + t * dy);
}

function rk4MicroStep(
  rhs: (t: number, y: number[]) => number[],
  t: number,
  y: number[],
  h: number,
): number[] | null {
  if (h === 0) return y.slice();
  const n = y.length;
  try {
    const k1 = rhs(t, y);
    const y2 = new Array<number>(n);
    for (let i = 0; i < n; i++) y2[i] = y[i] + 0.5 * h * k1[i];
    const k2 = rhs(t + 0.5 * h, y2);
    const y3 = new Array<number>(n);
    for (let i = 0; i < n; i++) y3[i] = y[i] + 0.5 * h * k2[i];
    const k3 = rhs(t + 0.5 * h, y3);
    const y4 = new Array<number>(n);
    for (let i = 0; i < n; i++) y4[i] = y[i] + h * k3[i];
    const k4 = rhs(t + h, y4);
    const out = new Array<number>(n);
    const w = h / 6;
    for (let i = 0; i < n; i++) {
      out[i] = y[i] + w * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
      if (!Number.isFinite(out[i])) return null;
    }
    return out;
  } catch {
    return null;
  }
}

function makeCollisionEvent(
  rhs: (t: number, y: number[]) => number[],
  radius: number,
  extractRel: (s: number[]) => Vec2,
) {
  const distOf = (s: number[]) => {
    const r = extractRel(s);
    return Math.hypot(r[0], r[1]);
  };

  return (tPrev: number, yPrev: number[], tCurr: number, yCurr: number[]) => {
    const rPrev = extractRel(yPrev);
    const rCurr = extractRel(yCurr);
    const dCurr = Math.hypot(rCurr[0], rCurr[1]);
    const minSeg = segmentMinDistanceToOrigin(rPrev, rCurr);

    if (dCurr > radius && minSeg > radius * 1.08) {
      return { hit: false };
    }

    const h = tCurr - tPrev;
    if (!(h > 0)) {
      return dCurr <= radius ? { hit: true, tEvent: tCurr, yEvent: yCurr } : { hit: false };
    }

    // Sub-sample true curved trajectory along [tPrev, tCurr] with 8 RK4 micro-steps
    const subN = 8;
    const subH = h / subN;
    let aT = tPrev;
    let aY = yPrev;
    let aRel = rPrev;
    let bracketFound = false;
    let bT = tCurr;
    let bY: number[] | null = yCurr;

    for (let s = 1; s <= subN; s++) {
      const nextT = tPrev + s * subH;
      const nextY = rk4MicroStep(rhs, aT, aY, subH);
      if (!nextY) {
        bT = nextT;
        bY = null;
        bracketFound = true;
        break;
      }
      const nextD = distOf(nextY);
      if (nextD <= radius) {
        bT = nextT;
        bY = nextY;
        bracketFound = true;
        break;
      }
      const nextRel = extractRel(nextY);
      if (segmentMinDistanceToOrigin(aRel, nextRel) <= radius * 1.05) {
        // Golden-section search for true minimum curve separation on [aT, nextT]
        const phi = 0.6180339887498949;
        let gLo = 0;
        let gHi = subH;
        let c = gHi - phi * (gHi - gLo);
        let d = gLo + phi * (gHi - gLo);
        const evalDist = (tau: number) => {
          const ys = rk4MicroStep(rhs, aT, aY, tau);
          return ys ? { d: distOf(ys), ys } : { d: 0, ys: null };
        };
        let fc = evalDist(c);
        let fd = evalDist(d);
        for (let it = 0; it < 24; it++) {
          if (fc.d < fd.d) {
            gHi = d;
            d = c;
            fd = fc;
            c = gHi - phi * (gHi - gLo);
            fc = evalDist(c);
          } else {
            gLo = c;
            c = d;
            fc = fd;
            d = gLo + phi * (gHi - gLo);
            fd = evalDist(d);
          }
        }
        const bestTau = fc.d <= fd.d ? c : d;
        const bestMin = fc.d <= fd.d ? fc : fd;
        if (bestMin.d <= radius) {
          bT = aT + bestTau;
          bY = bestMin.ys;
          bracketFound = true;
          break;
        }
      }
      aT = nextT;
      aY = nextY;
      aRel = nextRel;
    }

    if (!bracketFound) {
      if (dCurr <= radius) {
        // Fallback when outer low-order solver entered radius slightly ahead of RK4 micro-curve
        bT = tCurr;
        bY = yCurr;
      } else {
        return { hit: false };
      }
    }

    // Refine exact surface crossing |r(t_col)| = radius on [aT, bT] via bisection
    const span = bT - aT;
    let lo = 0;
    let hi = span;
    let bestT = bT;
    let bestState = bY ?? yPrev;
    for (let iter = 0; iter < 44; iter++) {
      const mid = 0.5 * (lo + hi);
      const yMid = rk4MicroStep(rhs, aT, aY, mid);
      const dMid = yMid ? distOf(yMid) : 0;
      if (dMid <= radius) {
        hi = mid;
        bestT = aT + mid;
        if (yMid) bestState = yMid;
        if (yMid && Math.abs(dMid - radius) <= 1e-11 * radius) break;
      } else {
        lo = mid;
      }
    }

    return { hit: true, tEvent: bestT, yEvent: bestState };
  };
}

export function simulateTwoBody(config: SimulationConfig): TwoBodyResult {
  const grid = makeTimeGrid(config.totalTime, config.dt);
  const y0 = [
    config.r1[0],
    config.r1[1],
    config.r2[0],
    config.r2[1],
    config.v1[0],
    config.v1[1],
    config.v2[0],
    config.v2[1],
  ];

  const m1 = config.m1;
  const m2 = config.m2;
  const G = config.G;

  const rhsInto = (_t: number, y: number[], out: number[]): void => {
    const dx = y[2] - y[0];
    const dy = y[3] - y[1];
    const r = hypot2(dx, dy);
    if (!Number.isFinite(r) || r <= 0) {
      throw new Error('Bodies occupy the same position; acceleration is undefined.');
    }
    const ux = dx / r;
    const uy = dy / r;
    const mag1 = accelMagOverDistSq(G, m2, r);
    const mag2 = accelMagOverDistSq(G, m1, r);
    out[0] = y[4];
    out[1] = y[5];
    out[2] = y[6];
    out[3] = y[7];
    out[4] = mag1 * ux;
    out[5] = mag1 * uy;
    out[6] = -mag2 * ux;
    out[7] = -mag2 * uy;
  };

  const accelInto = (y: number[], out: number[]): void => {
    const dx = y[2] - y[0];
    const dy = y[3] - y[1];
    const r = hypot2(dx, dy);
    if (!Number.isFinite(r) || r <= 0) {
      throw new Error('Bodies occupy the same position; acceleration is undefined.');
    }
    const ux = dx / r;
    const uy = dy / r;
    const mag1 = accelMagOverDistSq(G, m2, r);
    const mag2 = accelMagOverDistSq(G, m1, r);
    out[0] = mag1 * ux;
    out[1] = mag1 * uy;
    out[2] = -mag2 * ux;
    out[3] = -mag2 * uy;
  };

  const rhs = (_t: number, y: number[]): number[] => {
    const r1: Vec2 = [y[0], y[1]];
    const r2: Vec2 = [y[2], y[3]];
    const [a1, a2] = gravitationalAccelerations(m1, m2, r1, r2, G);
    return [y[4], y[5], y[6], y[7], a1[0], a1[1], a2[0], a2[1]];
  };

  const accel = (y: number[]): number[] => {
    const [a1, a2] = gravitationalAccelerations(m1, m2, [y[0], y[1]], [y[2], y[3]], G);
    return [a1[0], a1[1], a2[0], a2[1]];
  };

  const event =
    config.collisionRadius > 0
      ? makeCollisionEvent(rhs, config.collisionRadius, (s) => [s[2] - s[0], s[3] - s[1]])
      : undefined;

  const start = performance.now();
  let solved: { states: number[][]; times: number[]; accepted: number; terminated: boolean };
  try {
    solved = solve(rhs, y0, grid, config.solver, {
      accel,
      rhsInto,
      accelInto,
      rtol: config.rtol,
      atol: config.atol,
      event,
    });
  } catch (err) {
    if (err instanceof SimulationError) throw err;
    const msg = err instanceof Error ? err.message : 'Integration failed.';
    if (/same position|separation is zero|undefined|collided/i.test(msg)) {
      throw new SimulationError(
        'The two bodies collided or reached zero separation during integration. Add tangential velocity, reduce the time step, or use a shorter total time.',
      );
    }
    throw new SimulationError(msg);
  }
  const { states, times, terminated } = solved;
  const runtimeMs = performance.now() - start;

  const n = states.length;
  if (n < 2) {
    throw new SimulationError(
      'Simulation produced fewer than 2 valid states. Check the initial separation, velocities, and time step.',
    );
  }
  const r1: Vec2[] = new Array(n);
  const r2: Vec2[] = new Array(n);
  const v1: Vec2[] = new Array(n);
  const v2: Vec2[] = new Array(n);
  const kineticArr: number[] = new Array(n);
  const potentialArr: number[] = new Array(n);
  const energy: number[] = new Array(n);
  const momentum: number[] = new Array(n);
  const linMomentum: Vec2[] = new Array(n);
  let minSeparation = Infinity;
  const gm1m2 = G * m1 * m2;
  const directPotSafe = Number.isFinite(gm1m2);
  const checkZeroCross = config.collisionRadius <= 0;

  for (let i = 0; i < n; i++) {
    const s = states[i];
    const x1 = s[0];
    const y1 = s[1];
    const x2 = s[2];
    const y2 = s[3];
    const vx1 = s[4];
    const vy1 = s[5];
    const vx2 = s[6];
    const vy2 = s[7];
    if (
      !Number.isFinite(x1) || !Number.isFinite(y1) ||
      !Number.isFinite(x2) || !Number.isFinite(y2) ||
      !Number.isFinite(vx1) || !Number.isFinite(vy1) ||
      !Number.isFinite(vx2) || !Number.isFinite(vy2)
    ) {
      throw new SimulationError(
        'Numerical divergence detected during integration. Reduce the time step or adjust initial conditions.',
      );
    }
    r1[i] = [x1, y1];
    r2[i] = [x2, y2];
    v1[i] = [vx1, vy1];
    v2[i] = [vx2, vy2];
    const cdx = x2 - x1;
    const cdy = y2 - y1;
    const currSep = hypot2(cdx, cdy);
    if (currSep < minSeparation) minSeparation = currSep;
    const ke = 0.5 * m1 * (vx1 * vx1 + vy1 * vy1) + 0.5 * m2 * (vx2 * vx2 + vy2 * vy2);
    const pe =
      currSep <= 0
        ? -Infinity
        : directPotSafe
          ? -gm1m2 / currSep
          : -G * (m1 / currSep) * m2;
    const en = ke + pe;
    const lz = m1 * (x1 * vy1 - y1 * vx1) + m2 * (x2 * vy2 - y2 * vx2);
    kineticArr[i] = ke;
    potentialArr[i] = pe;
    energy[i] = en;
    momentum[i] = lz;
    linMomentum[i] = [m1 * vx1 + m2 * vx2, m1 * vy1 + m2 * vy2];
    if (i > 0 && checkZeroCross) {
      const pdx = r2[i - 1][0] - r1[i - 1][0];
      const pdy = r2[i - 1][1] - r1[i - 1][1];
      const pr = hypot2(pdx, pdy);
      const dot = pdx * cdx + pdy * cdy;
      const cross = Math.abs(pdx * cdy - pdy * cdx);
      if (pr > 0 && currSep > 0 && dot <= 0 && cross <= 1e-10 * pr * currSep) {
        throw new SimulationError(
          'The two bodies collided or passed through zero separation during integration. Add tangential velocity, set a collision radius, or reduce the time step.',
        );
      }
    }
    if (!Number.isFinite(en) || !Number.isFinite(lz)) {
      throw new SimulationError(
        'The two bodies collided or reached zero separation during integration. Add tangential velocity, reduce the time step, or use a shorter total time.',
      );
    }
  }

  const finalSep = hypot2(r1[n - 1][0] - r2[n - 1][0], r1[n - 1][1] - r2[n - 1][1]);
  const collision: CollisionInfo = {
    occurred: terminated,
    radius: config.collisionRadius,
    impactTime: terminated ? times[n - 1] : null,
    impactSeparation: terminated ? finalSep : null,
    minSeparation,
    reason: terminated ? 'collision_radius_reached' : 'none',
  };

  return {
    time: times,
    r1,
    v1,
    r2,
    v2,
    config,
    kineticEnergy: kineticArr,
    potentialEnergy: potentialArr,
    energy,
    angularMomentum: momentum,
    linearMomentum: linMomentum,
    terminated,
    collision,
    runtimeMs,
    elementsInitial: orbitalElements(config.m1, config.m2, relativePosition(r1[0], r2[0]), relativeVelocity(v1[0], v2[0]), config.G),
    elementsFinal: orbitalElements(
      config.m1,
      config.m2,
      relativePosition(r1[n - 1], r2[n - 1]),
      relativeVelocity(v1[n - 1], v2[n - 1]),
      config.G,
    ),
  };
}

export function simulateReducedMass(config: SimulationConfig): ReducedMassResult {
  const grid = makeTimeGrid(config.totalTime, config.dt);
  const r0 = relativePosition(config.r1, config.r2);
  const v0 = relativeVelocity(config.v1, config.v2);
  const y0 = [r0[0], r0[1], v0[0], v0[1]];
  const mu = reducedMass(config.m1, config.m2);

  const m1 = config.m1;
  const m2 = config.m2;
  const G = config.G;
  const M = m1 + m2;
  const finiteM = Number.isFinite(M);

  const rhsInto = (_t: number, y: number[], out: number[]): void => {
    const rx = y[0];
    const ry = y[1];
    const norm = hypot2(rx, ry);
    if (!Number.isFinite(norm) || norm <= 0) {
      throw new Error('Relative separation is zero; acceleration is undefined.');
    }
    const ux = rx / norm;
    const uy = ry / norm;
    const mag = -(finiteM ? accelMagOverDistSq(G, M, norm) : accelMagOverDistSq(G, m1, norm) + accelMagOverDistSq(G, m2, norm));
    out[0] = y[2];
    out[1] = y[3];
    out[2] = mag * ux;
    out[3] = mag * uy;
  };

  const accelInto = (y: number[], out: number[]): void => {
    const rx = y[0];
    const ry = y[1];
    const norm = hypot2(rx, ry);
    if (!Number.isFinite(norm) || norm <= 0) {
      throw new Error('Relative separation is zero; acceleration is undefined.');
    }
    const ux = rx / norm;
    const uy = ry / norm;
    const mag = -(finiteM ? accelMagOverDistSq(G, M, norm) : accelMagOverDistSq(G, m1, norm) + accelMagOverDistSq(G, m2, norm));
    out[0] = mag * ux;
    out[1] = mag * uy;
  };

  const rhs = (_t: number, y: number[]): number[] => {
    const a = relativeAcceleration(m1, m2, [y[0], y[1]], G);
    return [y[2], y[3], a[0], a[1]];
  };

  const accel = (y: number[]): number[] => {
    const a = relativeAcceleration(m1, m2, [y[0], y[1]], G);
    return [a[0], a[1]];
  };

  const event =
    config.collisionRadius > 0
      ? makeCollisionEvent(rhs, config.collisionRadius, (s) => [s[0], s[1]])
      : undefined;

  const start = performance.now();
  let solved: { states: number[][]; times: number[]; accepted: number; terminated: boolean };
  try {
    solved = solve(rhs, y0, grid, config.solver, {
      accel,
      rhsInto,
      accelInto,
      rtol: config.rtol,
      atol: config.atol,
      event,
    });
  } catch (err) {
    if (err instanceof SimulationError) throw err;
    const msg = err instanceof Error ? err.message : 'Integration failed.';
    if (/same position|separation is zero|undefined|collided/i.test(msg)) {
      throw new SimulationError(
        'The relative separation reached zero during integration. Add tangential velocity, reduce the time step, or use a shorter total time.',
      );
    }
    throw new SimulationError(msg);
  }
  const { states, times, terminated } = solved;
  const runtimeMs = performance.now() - start;

  const n = states.length;
  if (n < 2) {
    throw new SimulationError(
      'Reduced-mass simulation produced fewer than 2 valid states. Check the initial parameters.',
    );
  }
  const r: Vec2[] = new Array(n);
  const v: Vec2[] = new Array(n);
  const energy: number[] = new Array(n);
  const momentum: number[] = new Array(n);
  let minSeparation = Infinity;
  const gm1m2 = G * m1 * m2;
  const directPotSafe = Number.isFinite(gm1m2);
  const checkZeroCross = config.collisionRadius <= 0;

  for (let i = 0; i < n; i++) {
    const s = states[i];
    const cx = s[0];
    const cy = s[1];
    const vx = s[2];
    const vy = s[3];
    if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(vx) || !Number.isFinite(vy)) {
      throw new SimulationError(
        'Numerical divergence detected in the reduced-mass model. Reduce the time step or adjust initial conditions.',
      );
    }
    r[i] = [cx, cy];
    v[i] = [vx, vy];
    const rNorm = hypot2(cx, cy);
    if (rNorm < minSeparation) minSeparation = rNorm;
    const pe =
      rNorm <= 0
        ? -Infinity
        : directPotSafe
          ? -gm1m2 / rNorm
          : -G * (m1 / rNorm) * m2;
    const en = 0.5 * mu * (vx * vx + vy * vy) + pe;
    const lz = mu * (cx * vy - cy * vx);
    energy[i] = en;
    momentum[i] = lz;
    if (i > 0 && checkZeroCross) {
      const px = r[i - 1][0];
      const py = r[i - 1][1];
      const pr = hypot2(px, py);
      const dot = px * cx + py * cy;
      const cross = Math.abs(px * cy - py * cx);
      if (pr > 0 && rNorm > 0 && dot <= 0 && cross <= 1e-10 * pr * rNorm) {
        throw new SimulationError(
          'The relative separation passed through zero during integration. Add tangential velocity, set a collision radius, or reduce the time step.',
        );
      }
    }
    if (!Number.isFinite(en) || !Number.isFinite(lz)) {
      throw new SimulationError(
        'The relative separation reached zero during integration. Add tangential velocity, reduce the time step, or use a shorter total time.',
      );
    }
  }

  const finalSep = hypot2(r[n - 1][0], r[n - 1][1]);
  const collision: CollisionInfo = {
    occurred: terminated,
    radius: config.collisionRadius,
    impactTime: terminated ? times[n - 1] : null,
    impactSeparation: terminated ? finalSep : null,
    minSeparation,
    reason: terminated ? 'collision_radius_reached' : 'none',
  };

  return {
    time: times,
    r,
    v,
    config,
    energy,
    angularMomentum: momentum,
    terminated,
    collision,
    runtimeMs,
    elementsInitial: orbitalElements(config.m1, config.m2, r[0], v[0], config.G),
    elementsFinal: orbitalElements(config.m1, config.m2, r[n - 1], v[n - 1], config.G),
  };
}

export function serializeTwoBody(result: TwoBodyResult) {
  const { config } = result;
  const idx = sampleIndices(result.time.length, config.sampleLimit);
  const M = config.m1 + config.m2;
  const com: Vec2[] = idx.map((i) => centerOfMass(config.m1, result.r1[i], config.m2, result.r2[i]));
  const rel: Vec2[] = idx.map((i) => relativePosition(result.r1[i], result.r2[i]));
  const sep: number[] = rel.map((p) => norm2(p));
  const relSpeed: number[] = idx.map((i) => norm2(relativeVelocity(result.v1[i], result.v2[i])));
  const force: number[] = sep.map((s) =>
    s > 0 ? gravitationalForceMagnitude(config.m1, config.m2, s, config.G) : 0,
  );
  const linMomSampled: Vec2[] = idx.map((i) => result.linearMomentum[i]);
  const linMomMag: number[] = linMomSampled.map((p) => norm2(p));

  return {
    model: 'two-body',
    config: {
      m1: config.m1,
      m2: config.m2,
      r1: config.r1,
      v1: config.v1,
      r2: config.r2,
      v2: config.v2,
      totalTime: config.totalTime,
      dt: config.dt,
      solver: config.solver,
      G: config.G,
      rtol: config.rtol,
      atol: config.atol,
      collisionRadius: config.collisionRadius,
    },
    solver: config.solver,
    solverLabel: SOLVER_LABELS[config.solver],
    steps: result.time.length - 1,
    runtimeMs: result.runtimeMs,
    terminated: result.terminated,
    collision: result.collision,
    sampled: idx.length,
    reducedMass: reducedMass(config.m1, config.m2),
    totalMass: M,
    energyDrift: computeDrift(result.energy),
    angularMomentumDrift: computeDrift(result.angularMomentum),
    linearMomentumDrift: computeMomentumDrift(
      result.linearMomentum,
      config.m1,
      result.v1[0],
      config.m2,
      result.v2[0],
    ),
    comDrift: computeComDrift(
      result.time,
      result.r1,
      result.r2,
      config.m1,
      config.m2,
      result.v1[0],
      result.v2[0],
    ),
    elementsInitial: result.elementsInitial,
    elementsFinal: result.elementsFinal,
    series: {
      time: roundList1D(idx.map((i) => result.time[i])),
      r1: roundList2D(idx.map((i) => result.r1[i])),
      v1: roundList2D(idx.map((i) => result.v1[i])),
      r2: roundList2D(idx.map((i) => result.r2[i])),
      v2: roundList2D(idx.map((i) => result.v2[i])),
      com: roundList2D(com),
      relative: roundList2D(rel),
      separation: roundList1D(sep),
      relativeSpeed: roundList1D(relSpeed),
      force: roundList1D(force),
      kineticEnergy: roundList1D(idx.map((i) => result.kineticEnergy[i])),
      potentialEnergy: roundList1D(idx.map((i) => result.potentialEnergy[i])),
      energy: roundList1D(idx.map((i) => result.energy[i])),
      angularMomentum: roundList1D(idx.map((i) => result.angularMomentum[i])),
      linearMomentum: roundList2D(linMomSampled),
      linearMomentumMagnitude: roundList1D(linMomMag),
    },
  };
}

export function serializeReducedMass(result: ReducedMassResult) {
  const { config } = result;
  const idx = sampleIndices(result.time.length, config.sampleLimit);
  return {
    model: 'reduced-mass',
    config: {
      m1: config.m1,
      m2: config.m2,
      r1: config.r1,
      v1: config.v1,
      r2: config.r2,
      v2: config.v2,
      totalTime: config.totalTime,
      dt: config.dt,
      solver: config.solver,
      G: config.G,
      rtol: config.rtol,
      atol: config.atol,
      collisionRadius: config.collisionRadius,
    },
    solver: config.solver,
    solverLabel: SOLVER_LABELS[config.solver],
    steps: result.time.length - 1,
    runtimeMs: result.runtimeMs,
    terminated: result.terminated,
    collision: result.collision,
    sampled: idx.length,
    reducedMass: reducedMass(config.m1, config.m2),
    totalMass: config.m1 + config.m2,
    energyDrift: computeDrift(result.energy),
    angularMomentumDrift: computeDrift(result.angularMomentum),
    elementsInitial: result.elementsInitial,
    elementsFinal: result.elementsFinal,
    series: {
      time: roundList1D(idx.map((i) => result.time[i])),
      relative: roundList2D(idx.map((i) => result.r[i])),
      relativeSpeed: roundList1D(idx.map((i) => norm2(result.v[i]))),
      separation: roundList1D(idx.map((i) => norm2(result.r[i]))),
      energy: roundList1D(idx.map((i) => result.energy[i])),
      angularMomentum: roundList1D(idx.map((i) => result.angularMomentum[i])),
    },
  };
}

export function interpolateVec2(srcTime: number[], srcVals: Vec2[], dstTime: number[]): Vec2[] {
  const out: Vec2[] = new Array(dstTime.length);
  let j = 0;
  for (let i = 0; i < dstTime.length; i++) {
    const t = dstTime[i];
    while (j < srcTime.length - 2 && srcTime[j + 1] < t) j++;
    const t0 = srcTime[j];
    const t1 = srcTime[j + 1];
    const alpha = t1 > t0 ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : 0;
    out[i] = [
      srcVals[j][0] + alpha * (srcVals[j + 1][0] - srcVals[j][0]),
      srcVals[j][1] + alpha * (srcVals[j + 1][1] - srcVals[j][1]),
    ];
  }
  return out;
}

export function compareModels(config: SimulationConfig) {
  const start = performance.now();
  const twoBody = simulateTwoBody(config);
  const reduced = simulateReducedMass(config);
  const runtimeMs = performance.now() - start;

  const tbTime = twoBody.time;
  const tbR1 = twoBody.r1;
  const tbR2 = twoBody.r2;
  const tbV1 = twoBody.v1;
  const tbV2 = twoBody.v2;
  const redTime = reduced.time;
  const redR = reduced.r;
  const redV = reduced.v;

  const tMax = Math.min(tbTime[tbTime.length - 1], redTime[redTime.length - 1]);
  const n = Math.min(tbTime.length, redTime.length);
  const idx = sampleIndices(n, config.sampleLimit);
  const sampleCount = idx.length;

  const sampledTime = new Array<number>(sampleCount);
  const sampledOrig = new Array<Vec2>(sampleCount);
  const sampledRed = new Array<Vec2>(sampleCount);
  const sampledPosDiff = new Array<number>(sampleCount);
  const sampledVelDiff = new Array<number>(sampleCount);

  let jTb = 0;
  let jRed = 0;
  const tbLimit = tbTime.length - 2;
  const redLimit = redTime.length - 2;
  let sampleCursor = 0;
  let nextSampleIdx = sampleCount > 0 ? idx[0] : -1;

  let maxPos = 0;
  let sumPos = 0;
  let maxVel = 0;
  let sumVel = 0;
  let lastDp = 0;
  let lastDv = 0;
  let maxOrigNorm = 1e-300;
  const denomN = n > 1 ? n - 1 : 1;

  for (let i = 0; i < n; i++) {
    const t = n > 1 ? (tMax * i) / denomN : 0;

    while (jTb < tbLimit && tbTime[jTb + 1] < t) jTb++;
    const tbT0 = tbTime[jTb];
    const tbT1 = tbTime[jTb + 1];
    const aTb = tbT1 > tbT0 ? Math.min(1, Math.max(0, (t - tbT0) / (tbT1 - tbT0))) : 0;

    const tbRx0 = tbR1[jTb][0] - tbR2[jTb][0];
    const tbRy0 = tbR1[jTb][1] - tbR2[jTb][1];
    const tbRx1 = tbR1[jTb + 1][0] - tbR2[jTb + 1][0];
    const tbRy1 = tbR1[jTb + 1][1] - tbR2[jTb + 1][1];
    const origX = tbRx0 + aTb * (tbRx1 - tbRx0);
    const origY = tbRy0 + aTb * (tbRy1 - tbRy0);

    const tbVx0 = tbV1[jTb][0] - tbV2[jTb][0];
    const tbVy0 = tbV1[jTb][1] - tbV2[jTb][1];
    const tbVx1 = tbV1[jTb + 1][0] - tbV2[jTb + 1][0];
    const tbVy1 = tbV1[jTb + 1][1] - tbV2[jTb + 1][1];
    const origVx = tbVx0 + aTb * (tbVx1 - tbVx0);
    const origVy = tbVy0 + aTb * (tbVy1 - tbVy0);

    while (jRed < redLimit && redTime[jRed + 1] < t) jRed++;
    const redT0 = redTime[jRed];
    const redT1 = redTime[jRed + 1];
    const aRed = redT1 > redT0 ? Math.min(1, Math.max(0, (t - redT0) / (redT1 - redT0))) : 0;

    const redX = redR[jRed][0] + aRed * (redR[jRed + 1][0] - redR[jRed][0]);
    const redY = redR[jRed][1] + aRed * (redR[jRed + 1][1] - redR[jRed][1]);
    const redVx = redV[jRed][0] + aRed * (redV[jRed + 1][0] - redV[jRed][0]);
    const redVy = redV[jRed][1] + aRed * (redV[jRed + 1][1] - redV[jRed][1]);

    const dp = hypot2(origX - redX, origY - redY);
    const dv = hypot2(origVx - redVx, origVy - redVy);
    lastDp = dp;
    lastDv = dv;
    if (dp > maxPos) maxPos = dp;
    sumPos += dp;
    if (dv > maxVel) maxVel = dv;
    sumVel += dv;
    const origNorm = hypot2(origX, origY);
    if (origNorm > maxOrigNorm) maxOrigNorm = origNorm;

    if (i === nextSampleIdx) {
      sampledTime[sampleCursor] = roundNum(t);
      sampledOrig[sampleCursor] = [roundNum(origX), roundNum(origY)];
      sampledRed[sampleCursor] = [roundNum(redX), roundNum(redY)];
      sampledPosDiff[sampleCursor] = roundNum(dp);
      sampledVelDiff[sampleCursor] = roundNum(dv);
      sampleCursor++;
      nextSampleIdx = sampleCursor < sampleCount ? idx[sampleCursor] : -1;
    }
  }

  return {
    config: {
      m1: config.m1,
      m2: config.m2,
      r1: config.r1,
      v1: config.v1,
      r2: config.r2,
      v2: config.v2,
      totalTime: config.totalTime,
      dt: config.dt,
      solver: config.solver,
      G: config.G,
      rtol: config.rtol,
      atol: config.atol,
      collisionRadius: config.collisionRadius,
    },
    statistics: {
      maxPositionDifference: maxPos,
      meanPositionDifference: sumPos / n,
      finalPositionDifference: lastDp,
      maxVelocityDifference: maxVel,
      meanVelocityDifference: sumVel / n,
      finalVelocityDifference: lastDv,
      relativePositionDifference: maxPos / maxOrigNorm,
      samples: sampleCount,
    },
    runtimeMs,
    reducedMass: reducedMass(config.m1, config.m2),
    totalMass: config.m1 + config.m2,
    elements: twoBody.elementsInitial,
    series: {
      time: sampledTime,
      originalRelative: sampledOrig,
      reducedRelative: sampledRed,
      positionDifference: sampledPosDiff,
      velocityDifference: sampledVelDiff,
    },
    twoBody: {
      energyDrift: computeDrift(twoBody.energy),
      angularMomentumDrift: computeDrift(twoBody.angularMomentum),
    },
    reducedMassModel: {
      energyDrift: computeDrift(reduced.energy),
      angularMomentumDrift: computeDrift(reduced.angularMomentum),
    },
  };
}
