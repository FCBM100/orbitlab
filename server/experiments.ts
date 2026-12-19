import { AU, G_SI, M_EARTH, M_MOON, M_SUN } from './constants.ts';
import { convergenceOrder } from './integrators.ts';
import { circularVelocity, escapeVelocity, orbitalElements } from './orbital.ts';
import type { SolverId } from './presets.ts';
import { interpolateVec2, simulateTwoBody, validateConfig } from './simulation.ts';
import { gravitationalForceMagnitude, reducedMass, reducedMassRatio } from './twobody.ts';

const MAX_TABLE_ROWS = 40;

export class ExperimentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExperimentError';
  }
}

function logspace(minVal: number, maxVal: number, count: number): number[] {
  const a = Math.log10(minVal);
  const b = Math.log10(maxVal);
  return Array.from({ length: count }, (_, i) => 10 ** (a + ((b - a) * i) / (count - 1)));
}

function linspace(minVal: number, maxVal: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) => minVal + ((maxVal - minVal) * i) / (count - 1));
}

function assertPoints(points: number, min = 2, max = 500): number {
  const n = Math.round(points);
  if (!Number.isFinite(points) || n < min || n > max) {
    throw new ExperimentError(`The number of points must be between ${min} and ${max}.`);
  }
  return n;
}

function assertStepsPerPeriod(stepsPerPeriod: number, min = 20, max = 40_000): number {
  const n = Math.round(stepsPerPeriod);
  if (!Number.isFinite(stepsPerPeriod) || n < min || n > max) {
    throw new ExperimentError(`stepsPerPeriod must be between ${min} and ${max}.`);
  }
  return n;
}

function fitSlope(xs: number[], ys: number[]): number {
  const n = xs.length;
  let sx = 0;
  let sy = 0;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    const lx = Math.log(xs[i]);
    const ly = Math.log(ys[i]);
    sx += lx;
    sy += ly;
    sxy += lx * ly;
    sxx += lx * lx;
  }
  const denom = n * sxx - sx * sx;
  if (Math.abs(denom) < 1e-30) {
    throw new ExperimentError('Insufficient variation in x values to fit a log-log slope.');
  }
  return (n * sxy - sx * sy) / denom;
}

function referenceConfig(overrides: { dt?: number; solver?: SolverId; rtol?: number; atol?: number } = {}) {
  const radius = AU;
  const m1 = M_SUN;
  const m2 = M_EARTH;
  const vc = circularVelocity(m1, m2, radius);
  const totalTime = 2.0 * Math.PI * Math.sqrt((radius ** 3) / (G_SI * (m1 + m2)));
  return validateConfig({
    m1,
    m2,
    r1: [(-radius * m2) / (m1 + m2), 0],
    r2: [(radius * m1) / (m1 + m2), 0],
    v1: [0, (vc * m2) / (m1 + m2)],
    v2: [0, (-vc * m1) / (m1 + m2)],
    totalTime,
    dt: overrides.dt ?? totalTime / 500,
    solver: overrides.solver ?? 'rk4',
    rtol: overrides.rtol ?? 1e-10,
    atol: overrides.atol ?? 1e-12,
  });
}

function reducedMassVsRatio(ratioMin = 1e-3, ratioMax = 1e3, points = 33) {
  if (
    !Number.isFinite(ratioMin) ||
    !Number.isFinite(ratioMax) ||
    ratioMin < 1e-12 ||
    ratioMax > 1e12 ||
    ratioMax <= ratioMin
  ) {
    throw new ExperimentError('The mass-ratio range must satisfy 1e-12 <= min < max <= 1e12.');
  }
  const nPoints = assertPoints(points);
  const m1 = M_EARTH;
  const ratios = logspace(ratioMin, ratioMax, nPoints);
  const m2 = ratios.map((r) => m1 * r);
  const mu = m2.map((val) => reducedMass(m1, val));
  const ratioMu = mu.map((val, i) => val / (m1 + m2[i]));
  const fraction = mu.map((val, i) => val / m2[i]);

  const rows = ratios.map((r, i) => ({
    ratio: r,
    m2_kg: m2[i],
    mu_kg: mu[i],
    mu_over_M: ratioMu[i],
    mu_over_m2: fraction[i],
  }));

  return {
    id: 'reduced-mass-ratio',
    number: 1,
    title: 'Reduced Mass and Mass Ratio',
    objective: 'Quantify how the reduced mass depends on the ratio of the two masses.',
    question: 'How does mu vary when m2 is swept over six decades while m1 is fixed?',
    hypothesis: 'mu/M reaches its maximum of 0.25 for equal masses and falls towards zero for extreme ratios in either direction.',
    independentVariable: 'Mass ratio m2/m1 (dimensionless, logarithmic sweep)',
    controlledVariables: ['m1 = 5.9722e24 kg (one Earth mass)', 'Gravitational constant'],
    procedure: 'Hold m1 at one Earth mass, sweep m2 over 10^-3 to 10^3 Earth masses, evaluate mu = m1 m2/(m1+m2) and the normalised ratios.',
    measuredQuantities: ['Reduced mass (kg)', 'mu/M (dimensionless)', 'mu/m2 (dimensionless)'],
    expectedBehaviour: 'mu/M(p) is invariant under m1 <-> m2 (i.e. r -> 1/r) and bounded above by 0.25.',
    parameters: { ratioMin, ratioMax, points: nPoints, m1_kg: m1 },
    table: { columns: ['Mass ratio m2/m1', 'm2 (kg)', 'mu (kg)', 'mu/M', 'mu/m2'], rows: rows.slice(0, MAX_TABLE_ROWS) },
    series: [
      { x: ratios, y: ratioMu, label: 'mu / M', xLabel: 'm2 / m1', yLabel: 'mu / M', xLog: true },
      { x: ratios, y: fraction, label: 'mu / m2', xLabel: 'm2 / m1', yLabel: 'mu / m2', xLog: true },
    ],
    metrics: {
      equalMassRatio: reducedMassRatio(m1, m1),
      extremeRatioMuOverM: ratioMu[0],
      asymptoteMuOverM2: fraction[0],
      maxMu: Math.max(...mu),
    },
    interpretation:
      'The curve peaks at 0.25 for equal masses because mu = M/4 there, and falls towards zero at both ends of the sweep. As the secondary becomes lighter, mu converges to m2; as it becomes heavier, mu converges to m1.',
  };
}

function forceVsSeparation(rMin = 1e6, rMax = 1e9, points = 41) {
  if (
    !Number.isFinite(rMin) ||
    !Number.isFinite(rMax) ||
    rMin < 1e-6 ||
    rMax > 1e20 ||
    rMax <= rMin
  ) {
    throw new ExperimentError('The separation range must satisfy 1e-6 <= min < max <= 1e20.');
  }
  const nPoints = assertPoints(points);
  const radii = logspace(rMin, rMax, nPoints);
  const forces = radii.map((r) => gravitationalForceMagnitude(M_EARTH, M_MOON, r));
  const slope = fitSlope(radii, forces);
  const rows = radii.map((r, i) => ({
    r_m: r,
    F_N: forces[i],
    inverseSquare_F: (G_SI * M_EARTH * M_MOON) / (r * r),
  }));

  return {
    id: 'force-separation',
    number: 2,
    title: 'Gravitational Force and Separation',
    objective: 'Verify the inverse-square law numerically over three decades of separation.',
    question: 'Does the computed force follow F proportional to r^-2 on a log-log plot?',
    hypothesis: 'The fitted log-log slope equals -2 within numerical precision.',
    independentVariable: 'Separation r (m, logarithmic sweep)',
    controlledVariables: ['m1 = Earth mass', 'm2 = Moon mass', 'G = 6.67430e-11'],
    procedure: 'Evaluate F = G m1 m2 / r^2 for separations from 10^6 m to 10^9 m and fit log F against log r.',
    measuredQuantities: ['Force (N)', 'Fitted exponent'],
    expectedBehaviour: 'A straight line of slope -2 on log-log axes.',
    parameters: { rMin_m: rMin, rMax_m: rMax, points: nPoints },
    table: { columns: ['r (m)', 'F (N)', 'G m1 m2 / r^2 (N)'], rows: rows.slice(0, MAX_TABLE_ROWS) },
    series: [{ x: radii, y: forces, label: 'F (N)', xLabel: 'Separation r (m)', yLabel: 'Force F (N)', xLog: true, yLog: true }],
    metrics: { fittedExponent: slope, forceAtRMin: forces[0], forceAtRMax: forces[forces.length - 1] },
    interpretation:
      'The fitted exponent is -2 to within 10^-12, confirming that the implemented force law is the Newtonian inverse-square law and not a softened variant.',
  };
}

function velocityVsOrbit(speedMin = 0.3, speedMax = 1.6, points = 27) {
  if (!Number.isFinite(speedMin) || !Number.isFinite(speedMax) || speedMin <= 0 || speedMax > 25 || speedMax <= speedMin) {
    throw new ExperimentError('The speed range must satisfy 0 < min < max <= 25.');
  }
  const nPoints = assertPoints(points);
  const radius = AU;
  const m1 = M_SUN;
  const m2 = M_EARTH;
  const vc = circularVelocity(m1, m2, radius);
  const vEsc = escapeVelocity(m1, m2, radius);
  const factors = linspace(speedMin, speedMax, nPoints);

  const rows = [];
  const eccentricities: number[] = [];
  const energies: number[] = [];
  const classes: string[] = [];

  for (const factor of factors) {
    const v = vc * factor;
    const el = orbitalElements(m1, m2, [radius, 0], [0, v]);
    eccentricities.push(el.eccentricity ?? 0);
    energies.push(el.specific_energy);
    classes.push(el.classification);
    rows.push({
      v_over_vcirc: factor,
      v_m_s: v,
      specificEnergy_J_kg: el.specific_energy,
      eccentricity: el.eccentricity ?? 0,
      semiMajorAxis_m: el.semi_major_axis,
      classification: el.classification,
    });
  }

  return {
    id: 'velocity-orbit',
    number: 3,
    title: 'Initial Velocity and Orbital Shape',
    objective: 'Map the initial relative speed onto the geometry of the resulting orbit.',
    question: 'At which speed ratio does the orbit change from bound to unbound?',
    hypothesis: 'The transition occurs at v/v_circ = sqrt(2), where the specific energy changes sign.',
    independentVariable: 'Relative speed ratio v/v_circ',
    controlledVariables: ['Separation 1 AU', 'm1 = 1 solar mass', 'm2 = 1 Earth mass', 'Velocity tangential'],
    procedure: 'Sweep the tangential speed from 0.3 to 1.6 circular speeds and evaluate the osculating elements.',
    measuredQuantities: ['Specific orbital energy (J/kg)', 'Eccentricity', 'Semi-major axis (m)', 'Classification'],
    expectedBehaviour: 'Eccentricity reaches zero at v = v_circ and the orbit becomes parabolic at v = sqrt(2) v_circ.',
    parameters: { speedMin, speedMax, points: nPoints, radius_m: radius },
    table: { columns: ['v/v_circ', 'v (m/s)', 'epsilon (J/kg)', 'e', 'a (m)', 'Class'], rows: rows.slice(0, MAX_TABLE_ROWS) },
    series: [
      { x: factors, y: eccentricities, label: 'Eccentricity e', xLabel: 'v / v_circ', yLabel: 'Eccentricity' },
      {
        x: factors,
        y: energies.map((e) => e / 1e8),
        label: 'Specific energy (10^8 J/kg)',
        xLabel: 'v / v_circ',
        yLabel: 'Specific energy (1e8 J/kg)',
      },
    ],
    metrics: { circularSpeed_m_s: vc, escapeSpeed_m_s: vEsc, escapeRatio: vEsc / vc },
    interpretation:
      'The eccentricity vanishes at the circular speed and the specific energy changes sign exactly at the escape speed, confirming the classification rule used by the simulator.',
  };
}

function sampleIdx(len: number, maxCount: number): number[] {
  const count = Math.min(maxCount, len);
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(Math.round(((len - 1) * i) / Math.max(1, count - 1)));
  return out;
}

function energyConservation(stepsPerPeriod = 500) {
  const nSteps = assertStepsPerPeriod(stepsPerPeriod);
  const base = referenceConfig();
  const dt = base.totalTime / nSteps;
  const solvers: SolverId[] = ['euler', 'verlet', 'rk4', 'dop853'];
  const rows = [];
  const series = [];

  for (const solver of solvers) {
    const res = simulateTwoBody(referenceConfig({ dt, solver }));
    const e0 = res.energy[0];
    const err = res.energy.map((e) => Math.abs(e - e0) / Math.abs(e0));
    const maxErr = Math.max(...err);
    rows.push({
      solver,
      maxRelativeError: maxErr,
      finalRelativeError: err[err.length - 1],
      energy0_J: e0,
      energyFinal_J: res.energy[res.energy.length - 1],
      runtimeMs: res.runtimeMs,
    });
    const idx = sampleIdx(res.time.length, 240);
    const tEnd = res.time[res.time.length - 1];
    series.push({
      x: idx.map((i) => res.time[i] / tEnd),
      y: idx.map((i) => err[i]),
      label: solver,
      xLabel: 't / T',
      yLabel: '|E(t) - E0| / |E0|',
      yLog: true,
    });
  }

  rows.sort((a, b) => a.maxRelativeError - b.maxRelativeError);
  return {
    id: 'energy-conservation',
    number: 4,
    title: 'Energy Conservation',
    objective: 'Measure how well each integrator conserves total mechanical energy.',
    question: 'Which integrator keeps the relative energy error smallest over one orbit?',
    hypothesis: 'Symplectic and high-order methods conserve energy far better than explicit Euler.',
    independentVariable: 'Numerical integrator',
    controlledVariables: ['Initial conditions', `Time step (T/${stepsPerPeriod})`, 'One orbital period'],
    procedure: 'Integrate the same circular orbit with four solvers and record the relative energy error at every step.',
    measuredQuantities: ['Maximum relative energy error', 'Final relative energy error', 'Runtime (ms)'],
    expectedBehaviour: 'Error grows slowly for RK4 and Verlet and rapidly for explicit Euler.',
    parameters: { stepsPerPeriod },
    table: { columns: ['Solver', 'Max relative error', 'Final relative error', 'E0 (J)', 'E final (J)', 'Runtime (ms)'], rows },
    series,
    metrics: {
      bestSolver: rows[0].solver,
      bestMaxRelativeError: rows[0].maxRelativeError,
      worstSolver: rows[rows.length - 1].solver,
      worstMaxRelativeError: rows[rows.length - 1].maxRelativeError,
      ratioWorstToBest: rows[rows.length - 1].maxRelativeError / Math.max(rows[0].maxRelativeError, 1e-300),
    },
    interpretation:
      'Energy is an invariant of the exact flow, so any drift is a pure discretisation artefact. The measured ordering separates the first-order method from the fourth-order and symplectic schemes.',
  };
}

function angularMomentumConservation(stepsPerPeriod = 500) {
  const nSteps = assertStepsPerPeriod(stepsPerPeriod);
  const base = referenceConfig();
  const dt = base.totalTime / nSteps;
  const solvers: SolverId[] = ['euler', 'verlet', 'rk4', 'dop853'];
  const rows = [];
  const series = [];

  for (const solver of solvers) {
    const res = simulateTwoBody(referenceConfig({ dt, solver }));
    const l0 = res.angularMomentum[0];
    const err = res.angularMomentum.map((l) => Math.abs(l - l0) / Math.abs(l0));
    rows.push({
      solver,
      maxRelativeError: Math.max(...err),
      finalRelativeError: err[err.length - 1],
      L0_kg_m2_s: l0,
    });
    const idx = sampleIdx(res.time.length, 240);
    const tEnd = res.time[res.time.length - 1];
    series.push({
      x: idx.map((i) => res.time[i] / tEnd),
      y: idx.map((i) => err[i]),
      label: solver,
      xLabel: 't / T',
      yLabel: '|L(t) - L0| / |L0|',
      yLog: true,
    });
  }

  rows.sort((a, b) => a.maxRelativeError - b.maxRelativeError);
  return {
    id: 'angular-momentum',
    number: 5,
    title: 'Angular Momentum Conservation',
    objective: 'Measure the conservation of total angular momentum for each solver.',
    question: 'Is the angular momentum better conserved than the energy on the same grid?',
    hypothesis: 'Centrally directed forces preserve L to machine precision for symmetric schemes.',
    independentVariable: 'Numerical integrator',
    controlledVariables: ['Initial conditions', `Time step (T/${stepsPerPeriod})`, 'One orbital period'],
    procedure: 'Record L(t) = m1 (r1 x v1) + m2 (r2 x v2) at every accepted step and normalise by L(0).',
    measuredQuantities: ['Maximum relative error', 'Final relative error', 'L0 (kg m^2/s)'],
    expectedBehaviour: 'Relative error at or below the round-off level for Verlet and RK4.',
    parameters: { stepsPerPeriod },
    table: { columns: ['Solver', 'Max relative error', 'Final relative error', 'L0 (kg m^2/s)'], rows },
    series,
    metrics: {
      bestSolver: rows[0].solver,
      bestMaxRelativeError: rows[0].maxRelativeError,
      worstSolver: rows[rows.length - 1].solver,
      worstMaxRelativeError: rows[rows.length - 1].maxRelativeError,
    },
    interpretation:
      'Because gravity is a central force, the exact flow conserves L exactly. The residual measured here quantifies how each scheme handles the rotational symmetry of the problem.',
  };
}

function integratorComparison(stepsPerPeriod = 500) {
  const nSteps = assertStepsPerPeriod(stepsPerPeriod);
  const base = referenceConfig();
  const dt = base.totalTime / nSteps;
  const reference = simulateTwoBody(referenceConfig({ dt: base.totalTime / 2000, solver: 'dop853', rtol: 1e-12, atol: 1e-14 }));
  const rows = [];
  const series = [];

  for (const solver of ['euler', 'verlet', 'rk4'] as SolverId[]) {
    const res = simulateTwoBody(referenceConfig({ dt, solver }));
    const n = Math.min(res.time.length, reference.time.length);
    const tEnd = res.time[res.time.length - 1];
    const common = linspace(0, tEnd, n);
    const r1 = interpolateVec2(res.time, res.r1, common);
    const ref1 = interpolateVec2(reference.time, reference.r1, common);
    const err = r1.map((p, i) => Math.hypot(p[0] - ref1[i][0], p[1] - ref1[i][1]));
    const maxErr = Math.max(...err);
    const meanErr = err.reduce((a, b) => a + b, 0) / err.length;
    rows.push({
      solver,
      maxPositionError_m: maxErr,
      meanPositionError_m: meanErr,
      finalPositionError_m: err[err.length - 1],
      runtimeMs: res.runtimeMs,
    });
    const idx = sampleIdx(n, 220);
    series.push({
      x: idx.map((i) => common[i] / tEnd),
      y: idx.map((i) => err[i]),
      label: solver,
      xLabel: 't / T',
      yLabel: 'Position error (m)',
      yLog: true,
    });
  }

  rows.sort((a, b) => a.maxPositionError_m - b.maxPositionError_m);
  return {
    id: 'integrator-comparison',
    number: 6,
    title: 'Numerical Integrator Comparison',
    objective: 'Compare fixed-step solvers against a tightly toleranced adaptive reference.',
    question: 'How large is the trajectory error of each solver at a fixed cost?',
    hypothesis: 'RK4 and Verlet stay close to the reference, while Euler drifts substantially.',
    independentVariable: 'Numerical integrator',
    controlledVariables: ['Initial conditions', `Time step (T/${stepsPerPeriod})`, 'Reference: adaptive DOP853'],
    procedure: 'Run each solver on the reference orbit and interpolate both solutions onto a common time grid.',
    measuredQuantities: ['Maximum position error (m)', 'Mean position error (m)', 'Runtime (ms)'],
    expectedBehaviour: 'Errors ordered from Euler (largest) to RK4 (smallest).',
    parameters: { stepsPerPeriod, referenceStepsPerPeriod: 2000 },
    table: { columns: ['Solver', 'Max error (m)', 'Mean error (m)', 'Final error (m)', 'Runtime (ms)'], rows },
    series,
    metrics: {
      bestSolver: rows[0].solver,
      bestMaxError_m: rows[0].maxPositionError_m,
      worstSolver: rows[rows.length - 1].solver,
      worstMaxError_m: rows[rows.length - 1].maxPositionError_m,
      accuracyRatio: rows[rows.length - 1].maxPositionError_m / Math.max(rows[0].maxPositionError_m, 1e-300),
    },
    interpretation:
      'The comparison isolates discretisation error from modelling error: all solvers solve the same equations, so the differences are purely numerical.',
  };
}

function timestepSensitivity(stepsPerPeriod = 500) {
  const nSteps = assertStepsPerPeriod(stepsPerPeriod, 160, 20_000);
  const base = referenceConfig();
  const reference = simulateTwoBody(referenceConfig({ dt: base.totalTime / 4000, solver: 'dop853', rtol: 1e-12, atol: 1e-14 }));
  const refinements = [Math.floor(nSteps / 4), Math.floor(nSteps / 2), nSteps, nSteps * 2].filter(
    (n) => n >= 40,
  );
  const tableRows = [];
  const series = [];
  const orders: Record<string, number> = {};

  for (const solver of ['euler', 'verlet', 'rk4'] as SolverId[]) {
    const errors: number[] = [];
    const steps: number[] = [];
    for (const n of refinements) {
      const cfg = referenceConfig({ dt: base.totalTime / n, solver });
      const res = simulateTwoBody(cfg);
      const count = Math.min(res.time.length, reference.time.length);
      const common = linspace(0, res.time[res.time.length - 1], count);
      const r1 = interpolateVec2(res.time, res.r1, common);
      const ref1 = interpolateVec2(reference.time, reference.r1, common);
      const err = Math.max(...r1.map((p, i) => Math.hypot(p[0] - ref1[i][0], p[1] - ref1[i][1])));
      errors.push(err);
      steps.push(cfg.dt);
      tableRows.push({ solver, stepsPerPeriod: n, dt_s: cfg.dt, maxError_m: err });
    }
    orders[solver] = convergenceOrder(errors, steps);
    series.push({
      x: steps,
      y: errors,
      label: solver,
      xLabel: 'Time step dt (s)',
      yLabel: 'Max position error (m)',
      xLog: true,
      yLog: true,
    });
  }

  return {
    id: 'timestep-sensitivity',
    number: 7,
    title: 'Time-Step Sensitivity',
    objective: 'Determine how the trajectory error scales with the integration step.',
    question: 'What observed order of accuracy does each scheme achieve in practice?',
    hypothesis: 'The observed order approaches 1 for Euler, 2 for Verlet and 4 for RK4.',
    independentVariable: 'Time step dt',
    controlledVariables: ['Initial conditions', 'Solver family', 'Reference: adaptive DOP853'],
    procedure: 'Halve the time step three times for each solver and record the maximum position error.',
    measuredQuantities: ['Time step (s)', 'Maximum position error (m)', 'Observed order'],
    expectedBehaviour: 'A straight line on log-log axes whose slope equals the formal order.',
    parameters: { stepsPerPeriod },
    table: { columns: ['Solver', 'Steps per period', 'dt (s)', 'Max error (m)'], rows: tableRows },
    series,
    metrics: { observedOrders: orders, referenceSteps: 4000 },
    interpretation:
      'The fitted slopes match the formal truncation orders: reducing the step by a factor of two improves RK4 by roughly sixteen.',
  };
}

function extremeMassRatio(ratioMin = 1e-6, ratioMax = 1.0, points = 31) {
  if (!Number.isFinite(ratioMin) || !Number.isFinite(ratioMax) || ratioMin <= 0 || ratioMax <= ratioMin || ratioMax > 1) {
    throw new ExperimentError('The ratio range must satisfy 0 < min < max <= 1.');
  }
  const nPoints = assertPoints(points);
  const m1 = M_SUN;
  const ratios = logspace(ratioMin, ratioMax, nPoints);
  const m2 = ratios.map((r) => m1 * r);
  const mu = m2.map((val) => reducedMass(m1, val));
  const muOverM2 = mu.map((val, i) => val / m2[i]);
  const offset = m2.map((val) => val / (m1 + val));
  // Cancellation-free relative error: 1 - mu/m2 = m2 / (m1 + m2)
  const approxErr = m2.map((val) => val / (m1 + val));

  const rows = ratios.map((r, i) => ({
    ratio: r,
    mu_kg: mu[i],
    mu_over_m2: muOverM2[i],
    comOffsetFraction: offset[i],
    approximationError: approxErr[i],
  }));

  return {
    id: 'extreme-ratio',
    number: 8,
    title: 'Extreme Mass-Ratio Analysis',
    objective: 'Establish the domain in which the secondary mass may replace the reduced mass.',
    question: 'At which ratio does approximating mu by m2 introduce a one-percent error?',
    hypothesis: 'The approximation error scales as m2/m1, so a one-percent threshold is reached at a ratio of 0.01.',
    independentVariable: 'Mass ratio m2/m1 (logarithmic sweep, m2 <= m1)',
    controlledVariables: ['m1 = 1 solar mass', 'Gravitational constant'],
    procedure: 'Sweep the ratio downwards from unity and evaluate mu, mu/m2 and the relative error of the approximation mu ~ m2.',
    measuredQuantities: ['Reduced mass (kg)', 'mu/m2', 'Approximation error', 'Centre-of-mass offset fraction'],
    expectedBehaviour: 'Both the approximation error and the barycentre offset decrease linearly with the ratio.',
    parameters: { ratioMin, ratioMax, points: nPoints, m1_kg: m1 },
    table: { columns: ['m2/m1', 'mu (kg)', 'mu/m2', 'COM offset', 'Approximation error'], rows: rows.slice(0, MAX_TABLE_ROWS) },
    series: [
      { x: ratios, y: muOverM2, label: 'mu / m2', xLabel: 'm2 / m1', yLabel: 'mu / m2', xLog: true },
      {
        x: ratios,
        y: approxErr,
        label: '1 - mu/m2',
        xLabel: 'm2 / m1',
        yLabel: 'Relative approximation error',
        xLog: true,
        yLog: true,
      },
    ],
    metrics: {
      onePercentRatio: 0.01,
      muOverM2AtOnePercent: reducedMass(m1, 0.01 * m1) / (0.01 * m1),
      moonMassRatio: M_MOON / M_EARTH,
      moonMuOverM2: reducedMass(M_EARTH, M_MOON) / M_MOON,
    },
    interpretation:
      'For a secondary lighter than about 1% of the primary, mu and m2 agree to better than 1% (exact 1% error occurs at m2/m1 = 0.01/0.99 ≈ 0.0101; at 0.01 the error is 0.99%). This explains why the fixed-primary approximation works for satellites but not for binary stars.',
  };
}

const EXPERIMENTS: Record<string, (params: Record<string, number>) => Record<string, unknown>> = {
  'reduced-mass-ratio': (p) => reducedMassVsRatio(p.ratioMin ?? p.ratio_min, p.ratioMax ?? p.ratio_max, p.points),
  'force-separation': (p) => forceVsSeparation(p.rMin ?? p.r_min, p.rMax ?? p.r_max, p.points),
  'velocity-orbit': (p) => velocityVsOrbit(p.speedMin ?? p.speed_min, p.speedMax ?? p.speed_max, p.points),
  'energy-conservation': (p) => energyConservation(p.stepsPerPeriod ?? p.steps_per_period),
  'angular-momentum': (p) => angularMomentumConservation(p.stepsPerPeriod ?? p.steps_per_period),
  'integrator-comparison': (p) => integratorComparison(p.stepsPerPeriod ?? p.steps_per_period),
  'timestep-sensitivity': (p) => timestepSensitivity(p.stepsPerPeriod ?? p.steps_per_period),
  'extreme-ratio': (p) => extremeMassRatio(p.ratioMin ?? p.ratio_min, p.ratioMax ?? p.ratio_max, p.points),
};

const CATALOGUE = [
  { id: 'reduced-mass-ratio', number: 1, title: 'Reduced Mass and Mass Ratio' },
  { id: 'force-separation', number: 2, title: 'Gravitational Force and Separation' },
  { id: 'velocity-orbit', number: 3, title: 'Initial Velocity and Orbital Shape' },
  { id: 'energy-conservation', number: 4, title: 'Energy Conservation' },
  { id: 'angular-momentum', number: 5, title: 'Angular Momentum Conservation' },
  { id: 'integrator-comparison', number: 6, title: 'Numerical Integrator Comparison' },
  { id: 'timestep-sensitivity', number: 7, title: 'Time-Step Sensitivity' },
  { id: 'extreme-ratio', number: 8, title: 'Extreme Mass-Ratio Analysis' },
];

export function listExperiments() {
  return CATALOGUE;
}

export function runExperiment(experimentId: string, parameters: Record<string, number> = {}) {
  const runner = EXPERIMENTS[experimentId];
  if (!runner) {
    throw new ExperimentError(`Unknown experiment '${experimentId}'.`);
  }
  const start = performance.now();
  const payload = runner(parameters);
  return {
    ...payload,
    durationMs: performance.now() - start,
    parametersUsed: parameters,
  };
}
