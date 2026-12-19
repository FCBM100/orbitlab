import type { SolverId } from './presets.ts';

export const SUPPORTED_SOLVERS: SolverId[] = ['euler', 'symplectic-euler', 'verlet', 'leapfrog', 'rk4', 'dop853'];

export const SOLVER_LABELS: Record<SolverId, string> = {
  euler: 'Explicit Euler',
  'symplectic-euler': 'Semi-Implicit (Symplectic) Euler',
  verlet: 'Velocity Verlet',
  leapfrog: 'Leapfrog (Kick–Drift–Kick)',
  rk4: 'Classical Runge–Kutta 4',
  dop853: 'Dormand–Prince 5(4) Adaptive (DOP853 mode)',
};

export type Rhs = (t: number, y: number[]) => number[];
export type Accel = (y: number[]) => number[];
export type StopFn = (y: number[]) => boolean;
export type EventResult = { hit: boolean; tEvent?: number; yEvent?: number[] };
export type EventFn = (tPrev: number, yPrev: number[], tCurr: number, yCurr: number[]) => EventResult;

export class SolverError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SolverError';
  }
}

function checkSolver(name: string): SolverId {
  const key = name.trim().toLowerCase() as SolverId;
  if (!SUPPORTED_SOLVERS.includes(key)) {
    throw new SolverError(`Unsupported solver '${name}'. Choose one of ${SUPPORTED_SOLVERS.join(', ')}.`);
  }
  return key;
}

export function integrateFixedStep(
  f: Rhs,
  y0: number[],
  t: number[],
  method: SolverId,
  accel?: Accel,
  stop?: StopFn,
  event?: EventFn,
): { states: number[][]; times: number[]; accepted: number; terminated: boolean } {
  const key = checkSolver(method);
  if (key === 'dop853') {
    throw new SolverError('Use integrateAdaptive for the DOP853 method.');
  }
  if ((key === 'verlet' || key === 'leapfrog' || key === 'symplectic-euler') && !accel) {
    throw new SolverError(`${SOLVER_LABELS[key]} requires a position-based acceleration function.`);
  }

  const nSteps = t.length - 1;
  if (nSteps <= 0) {
    throw new SolverError('The time grid must contain at least two points.');
  }

  const n = y0.length;
  const states: number[][] = [y0.slice()];
  const times: number[] = [t[0]];
  let y = y0.slice();
  let terminated = false;
  let accepted = 0;

  for (let step = 0; step < nSteps; step++) {
    const tCurr = t[step];
    const tNext = t[step + 1];
    const h = tNext - tCurr;
    const yPrev = y;
    if (key === 'euler') {
      const k = f(tCurr, y);
      const next = new Array<number>(n);
      for (let i = 0; i < n; i++) next[i] = y[i] + h * k[i];
      y = next;
    } else if (key === 'symplectic-euler') {
      // Semi-implicit Euler: update velocity first, then position using updated velocity
      const half = n >> 1;
      const a0 = accel!(y);
      const next = y.slice();
      for (let i = 0; i < half; i++) {
        next[half + i] = y[half + i] + h * a0[i];
      }
      for (let i = 0; i < half; i++) {
        next[i] = y[i] + h * next[half + i];
      }
      y = next;
    } else if (key === 'rk4') {
      const k1 = f(tCurr, y);
      const y2 = new Array<number>(n);
      for (let i = 0; i < n; i++) y2[i] = y[i] + 0.5 * h * k1[i];
      const k2 = f(tCurr + 0.5 * h, y2);
      const y3 = new Array<number>(n);
      for (let i = 0; i < n; i++) y3[i] = y[i] + 0.5 * h * k2[i];
      const k3 = f(tCurr + 0.5 * h, y3);
      const y4 = new Array<number>(n);
      for (let i = 0; i < n; i++) y4[i] = y[i] + h * k3[i];
      const k4 = f(tCurr + h, y4);
      const next = new Array<number>(n);
      const w = h / 6.0;
      for (let i = 0; i < n; i++) next[i] = y[i] + w * (k1[i] + 2.0 * k2[i] + 2.0 * k3[i] + k4[i]);
      y = next;
    } else if (key === 'leapfrog') {
      // Kick–Drift–Kick (KDK) symplectic leapfrog
      const half = n >> 1;
      const a0 = accel!(y);
      const vHalf = new Array<number>(half);
      const next = y.slice();
      for (let i = 0; i < half; i++) {
        vHalf[i] = y[half + i] + 0.5 * h * a0[i];
        next[i] = y[i] + h * vHalf[i];
      }
      const a1 = accel!(next);
      for (let i = 0; i < half; i++) {
        next[half + i] = vHalf[i] + 0.5 * h * a1[i];
      }
      y = next;
    } else {
      // Velocity Verlet
      const half = n >> 1;
      const a0 = accel!(y);
      const next = y.slice();
      for (let i = 0; i < half; i++) {
        next[i] = y[i] + h * y[half + i] + 0.5 * h * h * a0[i];
      }
      const a1 = accel!(next);
      for (let i = 0; i < half; i++) {
        next[half + i] = y[half + i] + 0.5 * h * (a0[i] + a1[i]);
      }
      y = next;
    }

    for (let i = 0; i < n; i++) {
      if (!Number.isFinite(y[i])) {
        throw new SolverError(
          'Numerical divergence detected during integration. Bodies may have passed too close or the time step is too large.',
        );
      }
    }

    accepted = step + 1;
    if (event) {
      const ev = event(tCurr, yPrev, tNext, y);
      if (ev.hit) {
        states.push(ev.yEvent ?? y);
        times.push(ev.tEvent ?? tNext);
        terminated = true;
        break;
      }
    }
    states.push(y);
    times.push(tNext);
    if (stop && stop(y)) {
      terminated = true;
      break;
    }
  }

  return { states, times, accepted, terminated };
}

/**
 * Adaptive Dormand–Prince 5(4) (RK45) integrator with FSAL and quartic dense output.
 * Mirrors SciPy's solve_ivp API on the requested grid `t`, producing high-accuracy
 * reference trajectories for the `dop853` solver mode in Node.js without Python/SciPy.
 */
export function integrateAdaptive(
  f: Rhs,
  y0: number[],
  t: number[],
  rtol = 1e-10,
  atol = 1e-12,
  stop?: StopFn,
  event?: EventFn,
): { states: number[][]; times: number[]; accepted: number; terminated: boolean } {
  if (t.length < 2) {
    throw new SolverError('The time grid must contain at least two points.');
  }
  const tStart = t[0];
  const tEnd = t[t.length - 1];
  if (tEnd <= tStart) {
    throw new SolverError('The final time must be greater than the initial time.');
  }

  const n = y0.length;
  const states: number[][] = [y0.slice()];
  const times: number[] = [tStart];
  let currT = tStart;
  let currY = y0.slice();
  let prevSampleT = tStart;
  let prevSampleY = y0.slice();
  let k1 = f(currT, currY);
  let nextIdx = 1;
  let terminated = false;

  // Dormand–Prince 5(4) dense output (Hairer–Nørsett–Wanner Vol. I, eq. 6.13)
  const d1 = -12715105075 / 11282082432;
  const d3 = 87487479700 / 32700410799;
  const d4 = -10690763975 / 1880347072;
  const d5 = 701980252875 / 199316789632;
  const d6 = -1453857185 / 822651844;
  const d7 = 69997945 / 29380423;

  // Tight adaptive step sizing via Dormand-Prince 5(4) Butcher tableau
  let h = (tEnd - tStart) / Math.max(t.length - 1, 200);
  const maxStep = (tEnd - tStart) / 25;
  const maxSteps = 500_000;
  let steps = 0;

  while (nextIdx < t.length && steps < maxSteps) {
    steps++;
    if (!Number.isFinite(h) || h <= 0) {
      throw new SolverError(
        'Adaptive solver step size became invalid. Bodies may have collided or diverged.',
      );
    }
    if (h > maxStep) h = maxStep;
    if (currT + h > tEnd) h = tEnd - currT;
    const minH = 1e-15 * Math.max(1, Math.abs(currT));
    if (h <= minH) break;

    const yTmp = new Array<number>(n);
    let k2: number[] = [];
    let k3: number[] = [];
    let k4: number[] = [];
    let k5: number[] = [];
    let k6: number[] = [];
    let k7: number[] = [];
    const yNext = new Array<number>(n);
    let stageFinite = true;
    let errNormSq = 0;

    try {
      for (let i = 0; i < n; i++) yTmp[i] = currY[i] + h * (1 / 5) * k1[i];
      k2 = f(currT + h * (1 / 5), yTmp);

      for (let i = 0; i < n; i++) yTmp[i] = currY[i] + h * ((3 / 40) * k1[i] + (9 / 40) * k2[i]);
      k3 = f(currT + h * (3 / 10), yTmp);

      for (let i = 0; i < n; i++) {
        yTmp[i] = currY[i] + h * ((44 / 45) * k1[i] - (56 / 15) * k2[i] + (32 / 9) * k3[i]);
      }
      k4 = f(currT + h * (4 / 5), yTmp);

      for (let i = 0; i < n; i++) {
        yTmp[i] =
          currY[i] +
          h * ((19372 / 6561) * k1[i] - (25360 / 2187) * k2[i] + (64448 / 6561) * k3[i] - (212 / 729) * k4[i]);
      }
      k5 = f(currT + h * (8 / 9), yTmp);

      for (let i = 0; i < n; i++) {
        yTmp[i] =
          currY[i] +
          h *
            ((9017 / 3168) * k1[i] -
              (355 / 33) * k2[i] +
              (46732 / 5247) * k3[i] +
              (49 / 176) * k4[i] -
              (5103 / 18656) * k5[i]);
      }
      k6 = f(currT + h, yTmp);

      for (let i = 0; i < n; i++) {
        yNext[i] =
          currY[i] +
          h *
            ((35 / 384) * k1[i] +
              (500 / 1113) * k3[i] +
              (125 / 192) * k4[i] -
              (2187 / 6784) * k5[i] +
              (11 / 84) * k6[i]);
      }
      k7 = f(currT + h, yNext);

      for (let i = 0; i < n; i++) {
        if (!Number.isFinite(yNext[i]) || !Number.isFinite(k7[i])) {
          stageFinite = false;
          break;
        }
        const e =
          h *
          ((71 / 57600) * k1[i] -
            (71 / 16695) * k3[i] +
            (71 / 1920) * k4[i] -
            (17253 / 339200) * k5[i] +
            (22 / 525) * k6[i] -
            (1 / 40) * k7[i]);
        const scale = atol + rtol * Math.max(Math.abs(currY[i]), Math.abs(yNext[i]));
        const ratio = e / scale;
        if (!Number.isFinite(ratio)) {
          stageFinite = false;
          break;
        }
        errNormSq += ratio * ratio;
      }
    } catch {
      stageFinite = false;
    }

    if (!stageFinite) {
      if (h * 0.25 <= minH) {
        throw new SolverError(
          'Numerical divergence detected during integration. Bodies may have collided or come too close.',
        );
      }
      h *= 0.25;
      continue;
    }

    const errNorm = Math.sqrt(errNormSq / n);
    if (!Number.isFinite(errNorm)) {
      if (h * 0.25 <= minH) {
        throw new SolverError(
          'Numerical divergence detected during integration. Bodies may have collided or come too close.',
        );
      }
      h *= 0.25;
      continue;
    }

    if (errNorm <= 1.0 || h <= 1e-12 * Math.max(1, Math.abs(currT))) {
      // Accept step and evaluate requested grid points via exact quartic DOPRI5 dense output
      const newT = currT + h;
      while (nextIdx < t.length && t[nextIdx] <= newT + 1e-12 * Math.max(1, Math.abs(tEnd))) {
        const theta = Math.min(1, Math.max(0, (t[nextIdx] - currT) / h));
        const th1 = 1 - theta;
        const sample = new Array<number>(n);
        if (theta >= 1 - 1e-14) {
          for (let i = 0; i < n; i++) sample[i] = yNext[i];
        } else if (theta <= 1e-14) {
          for (let i = 0; i < n; i++) sample[i] = currY[i];
        } else {
          for (let i = 0; i < n; i++) {
            const ydiff = yNext[i] - currY[i];
            const bspl = h * k1[i] - ydiff;
            const rcont3 = ydiff - h * k7[i] - bspl;
            const rcont4 = h * (d1 * k1[i] + d3 * k3[i] + d4 * k4[i] + d5 * k5[i] + d6 * k6[i] + d7 * k7[i]);
            sample[i] = currY[i] + theta * (ydiff + th1 * (bspl + theta * (rcont3 + th1 * rcont4)));
          }
        }
        const tSample = t[nextIdx];
        if (event) {
          const ev = event(prevSampleT, prevSampleY, tSample, sample);
          if (ev.hit) {
            states.push(ev.yEvent ?? sample);
            times.push(ev.tEvent ?? tSample);
            nextIdx++;
            terminated = true;
            break;
          }
        }
        states.push(sample);
        times.push(tSample);
        prevSampleT = tSample;
        prevSampleY = sample;
        nextIdx++;
        if (stop && stop(sample)) {
          terminated = true;
          break;
        }
      }

      currT = newT;
      currY = yNext;
      k1 = k7;
      if (terminated) break;

      const factor = errNorm === 0 ? 5.0 : Math.min(5.0, Math.max(0.2, 0.9 * errNorm ** -0.2));
      h = Math.min(maxStep, h * factor);
    } else {
      const factor = Math.max(0.1, 0.9 * errNorm ** -0.25);
      h *= factor;
    }
  }

  if (states.length < 2) {
    throw new SolverError(
      'Adaptive solver could not advance the trajectory. Check the initial separation, velocities, and tolerances.',
    );
  }

  return { states, times, accepted: Math.max(0, states.length - 1), terminated };
}

export function solve(
  f: Rhs,
  y0: number[],
  t: number[],
  method: SolverId,
  opts: { accel?: Accel; rtol?: number; atol?: number; stop?: StopFn; event?: EventFn } = {},
): { states: number[][]; times: number[]; accepted: number; terminated: boolean } {
  const key = checkSolver(method);
  if (key === 'dop853') {
    return integrateAdaptive(f, y0, t, opts.rtol ?? 1e-10, opts.atol ?? 1e-12, opts.stop, opts.event);
  }
  return integrateFixedStep(f, y0, t, key, opts.accel, opts.stop, opts.event);
}

export function convergenceOrder(errors: number[], steps: number[]): number {
  if (errors.length !== steps.length || errors.length < 2) {
    throw new SolverError('At least two error/step pairs are required.');
  }
  const validE: number[] = [];
  const validH: number[] = [];
  for (let i = 0; i < errors.length; i++) {
    if (errors[i] > 0 && steps[i] > 0) {
      validE.push(errors[i]);
      validH.push(steps[i]);
    }
  }
  if (validE.length < 2) {
    throw new SolverError('Not enough positive error values to estimate an order.');
  }
  let sum = 0;
  for (let i = 1; i < validE.length; i++) {
    sum += (Math.log(validE[i]) - Math.log(validE[i - 1])) / (Math.log(validH[i]) - Math.log(validH[i - 1]));
  }
  return sum / (validE.length - 1);
}
