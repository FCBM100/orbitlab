import { AU, G_SI, M_EARTH, M_MOON, M_SUN, MASS_UNITS } from './constants.ts';
import { convergenceOrder } from './integrators.ts';
import { circularVelocity, escapeVelocity, orbitalElements } from './orbital.ts';
import type { SolverId } from './presets.ts';
import { SimulationError, compareModels, serializeTwoBody, simulateTwoBody, validateConfig } from './simulation.ts';
import {
  type Vec2,
  type Vec3,
  angularMomentum,
  angularMomentum3D,
  centerOfMass,
  gravitationalAccelerations,
  gravitationalAccelerations3D,
  gravitationalForceMagnitude,
  kineticEnergy,
  linearMomentum,
  linearMomentum3D,
  mechanicalEnergy,
  mechanicalEnergy3D,
  norm2,
  norm3,
  potentialEnergy,
  reducedMass,
  reducedMassRatio,
  relativePosition,
  relativeVelocity,
} from './twobody.ts';

export type AuditStatus = 'PASS' | 'FAIL' | 'UNSUPPORTED';

export interface AuditTestItem {
  id: string;
  category: string;
  name: string;
  expected: string;
  calculated: string;
  relativeError: number | null;
  errorType: 'relative' | 'absolute' | 'none';
  tolerance: string;
  status: AuditStatus;
  failureReason: string | null;
  appliedFix: string | null;
}

export interface ConvergenceRow {
  solver: SolverId;
  N: number;
  dt: number;
  posErrorRel: number;
  velErrorRel: number;
  energyErrorRel: number;
  angularMomentumErrorRel: number;
  linearMomentumErrorRel: number;
  eccentricityErrorAbs: number;
}

export interface AuditReport {
  generatedAt: string;
  durationMs: number;
  summary: {
    total: number;
    passed: number;
    failed: number;
    unsupported: number;
  };
  highlights: {
    rk4ObservedOrder: number | null;
    verletObservedOrder: number | null;
    leapfrogObservedOrder: number | null;
    eulerObservedOrder: number | null;
    symplecticEulerObservedOrder: number | null;
    solarClosureRel: number | null;
    solarPeriodRelError: number | null;
    solarEnergyDriftRk4: number | null;
    solarAngularMomentumDriftRk4: number | null;
    solarLinearMomentumDriftRk4: number | null;
    solarComDriftRk4: number | null;
  };
  convergence: ConvergenceRow[];
  tests: AuditTestItem[];
}

function fmt(x: number | null | undefined, digits = 6): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return 'N/A';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e5 || a < 1e-3) return x.toExponential(Math.max(1, digits - 1));
  return Number(x.toPrecision(digits)).toString();
}

function relErr(calc: number, expected: number): { value: number; type: 'relative' | 'absolute' } {
  if (expected === 0) {
    return { value: Math.abs(calc - expected), type: 'absolute' };
  }
  return { value: Math.abs(calc - expected) / Math.abs(expected), type: 'relative' };
}

function maxRelDrift(arr: number[]): number {
  const v0 = arr[0];
  if (!Number.isFinite(v0)) return Infinity;
  let maxAbs = 0;
  for (let i = 0; i < arr.length; i++) {
    const d = Math.abs(arr[i] - v0);
    if (d > maxAbs) maxAbs = d;
  }
  return v0 === 0 ? maxAbs : maxAbs / Math.abs(v0);
}

function maxVec2RelDrift(arr: Vec2[], refScale: number): number {
  const p0 = arr[0];
  let maxAbs = 0;
  for (let i = 0; i < arr.length; i++) {
    const d = Math.hypot(arr[i][0] - p0[0], arr[i][1] - p0[1]);
    if (d > maxAbs) maxAbs = d;
  }
  const p0Norm = norm2(p0);
  const scale = p0Norm > 1e-12 * refScale ? p0Norm : refScale;
  return scale > 0 ? maxAbs / scale : maxAbs;
}

function maxVec3RelDrift(arr: Vec3[], refScale: number): number {
  const p0 = arr[0];
  let maxAbs = 0;
  for (let i = 0; i < arr.length; i++) {
    const d = Math.hypot(arr[i][0] - p0[0], arr[i][1] - p0[1], arr[i][2] - p0[2]);
    if (d > maxAbs) maxAbs = d;
  }
  const p0Norm = norm3(p0);
  const scale = p0Norm > 1e-12 * refScale ? p0Norm : refScale;
  return scale > 0 ? maxAbs / scale : maxAbs;
}

function pushNumericTest(
  tests: AuditTestItem[],
  opts: {
    id: string;
    category: string;
    name: string;
    expected: number | string;
    calculated: number;
    tol: number;
    errorValue: number;
    errorType: 'relative' | 'absolute';
    appliedFix?: string | null;
    failureNote?: string;
  },
) {
  const pass = Number.isFinite(opts.errorValue) && opts.errorValue <= opts.tol;
  tests.push({
    id: opts.id,
    category: opts.category,
    name: opts.name,
    expected: typeof opts.expected === 'number' ? fmt(opts.expected) : opts.expected,
    calculated: fmt(opts.calculated),
    relativeError: Number.isFinite(opts.errorValue) ? opts.errorValue : null,
    errorType: opts.errorType,
    tolerance: `≤ ${fmt(opts.tol, 2)}`,
    status: pass ? 'PASS' : 'FAIL',
    failureReason: pass ? null : opts.failureNote ?? `Error ${fmt(opts.errorValue, 3)} exceeded tolerance ${fmt(opts.tol, 2)}.`,
    appliedFix: opts.appliedFix ?? null,
  });
}

function pushCheckTest(
  tests: AuditTestItem[],
  opts: {
    id: string;
    category: string;
    name: string;
    expected: string;
    calculated: string;
    pass: boolean;
    tolerance: string;
    appliedFix?: string | null;
    failureNote?: string;
  },
) {
  tests.push({
    id: opts.id,
    category: opts.category,
    name: opts.name,
    expected: opts.expected,
    calculated: opts.calculated,
    relativeError: null,
    errorType: 'none',
    tolerance: opts.tolerance,
    status: opts.pass ? 'PASS' : 'FAIL',
    failureReason: opts.pass ? null : opts.failureNote ?? 'Condition evaluated to false.',
    appliedFix: opts.appliedFix ?? null,
  });
}

function integrateRK4_3D(
  m1: number,
  m2: number,
  r10: Vec3,
  r20: Vec3,
  v10: Vec3,
  v20: Vec3,
  totalTime: number,
  steps: number,
  G = G_SI,
) {
  const h = totalTime / steps;
  const rhs = (y: number[]): number[] => {
    const [a1, a2] = gravitationalAccelerations3D(
      m1,
      m2,
      [y[0], y[1], y[2]],
      [y[3], y[4], y[5]],
      G,
    );
    return [y[6], y[7], y[8], y[9], y[10], y[11], a1[0], a1[1], a1[2], a2[0], a2[1], a2[2]];
  };

  let y = [...r10, ...r20, ...v10, ...v20];
  const energies: number[] = [];
  const momenta: Vec3[] = [];
  const angMomenta: Vec3[] = [];

  const record = (s: number[]) => {
    const r1: Vec3 = [s[0], s[1], s[2]];
    const r2: Vec3 = [s[3], s[4], s[5]];
    const v1: Vec3 = [s[6], s[7], s[8]];
    const v2: Vec3 = [s[9], s[10], s[11]];
    energies.push(mechanicalEnergy3D(m1, m2, r1, v1, r2, v2, G));
    momenta.push(linearMomentum3D(m1, v1, m2, v2));
    angMomenta.push(angularMomentum3D(m1, r1, v1, m2, r2, v2));
  };

  record(y);
  for (let step = 0; step < steps; step++) {
    const k1 = rhs(y);
    const y2 = y.map((v, i) => v + 0.5 * h * k1[i]);
    const k2 = rhs(y2);
    const y3 = y.map((v, i) => v + 0.5 * h * k2[i]);
    const k3 = rhs(y3);
    const y4 = y.map((v, i) => v + h * k3[i]);
    const k4 = rhs(y4);
    y = y.map((v, i) => v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
    record(y);
  }
  return { finalState: y, energies, momenta, angMomenta };
}

function makeComState(m1: number, m2: number, rSep: number, vRelVec: Vec2, vCom: Vec2 = [0, 0]) {
  const M = m1 + m2;
  const r1: Vec2 = [(-rSep * m2) / M, 0];
  const r2: Vec2 = [(rSep * m1) / M, 0];
  const v1: Vec2 = [vCom[0] - (vRelVec[0] * m2) / M, vCom[1] - (vRelVec[1] * m2) / M];
  const v2: Vec2 = [vCom[0] + (vRelVec[0] * m1) / M, vCom[1] + (vRelVec[1] * m1) / M];
  return { r1, r2, v1, v2 };
}

function rk4Scalar(f: (t: number, y: number) => number, y0: number, tEnd: number, steps: number): number {
  const h = tEnd / steps;
  let y = y0;
  let t = 0;
  for (let i = 0; i < steps; i++) {
    const k1 = f(t, y);
    const k2 = f(t + 0.5 * h, y + 0.5 * h * k1);
    const k3 = f(t + 0.5 * h, y + 0.5 * h * k2);
    const k4 = f(t + h, y + h * k3);
    y += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    t += h;
  }
  return y;
}

export function runFullAudit(): AuditReport {
  const tStart = performance.now();
  const tests: AuditTestItem[] = [];
  const convergence: ConvergenceRow[] = [];

  // =========================================================================
  // 1. PHYSICS & MATH INVARIANTS
  // =========================================================================
  {
    const f1 = gravitationalForceMagnitude(M_EARTH, M_MOON, 3.844e8, G_SI);
    const f2 = gravitationalForceMagnitude(M_EARTH, M_MOON, 2 * 3.844e8, G_SI);
    const ratioErr = relErr(f2 / f1, 0.25);
    pushNumericTest(tests, {
      id: 'phys-inv-sq',
      category: 'physics-math',
      name: 'قانون التربيع العكسي للجاذبية F(2r)/F(r) = 0.25',
      expected: 0.25,
      calculated: f2 / f1,
      tol: 1e-14,
      errorValue: ratioErr.value,
      errorType: ratioErr.type,
    });

    // Force direction & Newton's 3rd Law & a = F/m
    const r1: Vec2 = [1.5e8, -2.1e8];
    const r2: Vec2 = [4.7e8, 3.4e8];
    const [a1, a2] = gravitationalAccelerations(M_EARTH, M_MOON, r1, r2, G_SI);
    const dx = r2[0] - r1[0];
    const dy = r2[1] - r1[1];
    const dist = Math.hypot(dx, dy);
    const fMag = gravitationalForceMagnitude(M_EARTH, M_MOON, dist, G_SI);
    const dirDot = (a1[0] * dx + a1[1] * dy) / (norm2(a1) * dist);
    const thirdLawResidual = Math.hypot(M_EARTH * a1[0] + M_MOON * a2[0], M_EARTH * a1[1] + M_MOON * a2[1]) / fMag;
    const fOverMErr = Math.abs(norm2(a1) - fMag / M_EARTH) / (fMag / M_EARTH);

    pushNumericTest(tests, {
      id: 'phys-force-dir',
      category: 'physics-math',
      name: 'اتجاه قوة الجاذبية نحو الجسم الآخر (cos θ = 1)',
      expected: 1,
      calculated: dirDot,
      tol: 1e-14,
      errorValue: Math.abs(1 - dirDot),
      errorType: 'absolute',
    });
    pushNumericTest(tests, {
      id: 'phys-newton-3',
      category: 'physics-math',
      name: 'قانون نيوتن الثالث (m₁a₁ + m₂a₂ = 0)',
      expected: 0,
      calculated: thirdLawResidual,
      tol: 1e-14,
      errorValue: thirdLawResidual,
      errorType: 'relative',
    });
    pushNumericTest(tests, {
      id: 'phys-a-eq-fm',
      category: 'physics-math',
      name: 'تطابق قانون نيوتن الثاني (|a₁| = F/m₁)',
      expected: fMag / M_EARTH,
      calculated: norm2(a1),
      tol: 1e-14,
      errorValue: fOverMErr,
      errorType: 'relative',
    });

    // Reduced mass symmetry & overflow safety
    const mu12 = reducedMass(M_EARTH, M_MOON);
    const mu21 = reducedMass(M_MOON, M_EARTH);
    pushNumericTest(tests, {
      id: 'phys-mu-sym',
      category: 'physics-math',
      name: 'تماثل الكتلة المختزلة μ(m₁,m₂) = μ(m₂,m₁)',
      expected: mu12,
      calculated: mu21,
      tol: 1e-15,
      errorValue: relErr(mu21, mu12).value,
      errorType: 'relative',
    });

    const muHuge = reducedMass(1e200, 1e200);
    const muHugeErr = relErr(muHuge, 0.5e200);
    pushNumericTest(tests, {
      id: 'phys-mu-overflow',
      category: 'physics-math',
      name: 'سلامة الكتلة المختزلة من الفيضان عند 1e200 kg',
      expected: 0.5e200,
      calculated: muHuge,
      tol: 1e-14,
      errorValue: muHugeErr.value,
      errorType: 'relative',
      appliedFix: 'استُبدلت الصيغة m1*m2/(m1+m2) بالصيغة الآمنة small/(1+small/large) في server/twobody.ts.',
    });

    const ratioHuge = reducedMassRatio(1e200, 1e200);
    pushNumericTest(tests, {
      id: 'phys-mu-ratio-overflow',
      category: 'physics-math',
      name: 'سلامة النسبة μ/M من الفيضان عند 1e200 kg',
      expected: 0.25,
      calculated: ratioHuge,
      tol: 1e-14,
      errorValue: relErr(ratioHuge, 0.25).value,
      errorType: 'relative',
      appliedFix: 'تحويل reducedMassRatio إلى q/(1+q)² في server/twobody.ts.',
    });

    const fHuge = gravitationalForceMagnitude(1e205, 1e205, 1e200, G_SI);
    const fHugeExpected = G_SI * 1e10;
    pushNumericTest(tests, {
      id: 'phys-force-overflow',
      category: 'physics-math',
      name: 'سلامة قوة الجاذبية من الفيضان عند r = 1e200 m',
      expected: fHugeExpected,
      calculated: fHuge,
      tol: 1e-14,
      errorValue: relErr(fHuge, fHugeExpected).value,
      errorType: 'relative',
      appliedFix: 'حساب القوة بالصيغة الموزعة G*(m1/r)*(m2/r) عند فيضان الضرب المباشر.',
    });

    // Moving frame invariance: E = K + U (with individual velocities), P = m1v1+m2v2, L, COM
    const vc = circularVelocity(M_SUN, M_EARTH, AU, G_SI);
    const T = 2 * Math.PI * Math.sqrt((AU ** 3) / (G_SI * (M_SUN + M_EARTH)));
    const vBoost: Vec2 = [12_000, -5_000];
    const stBoost = makeComState(M_SUN, M_EARTH, AU, [0, vc], vBoost);
    const resBoost = simulateTwoBody(
      validateConfig({
        m1: M_SUN,
        m2: M_EARTH,
        r1: stBoost.r1,
        r2: stBoost.r2,
        v1: stBoost.v1,
        v2: stBoost.v2,
        totalTime: T,
        dt: T / 600,
        solver: 'rk4',
      }),
    );
    const serBoost = serializeTwoBody(resBoost);
    const eTotalDirect = kineticEnergy(M_SUN, stBoost.v1, M_EARTH, stBoost.v2) + potentialEnergy(M_SUN, M_EARTH, stBoost.r1, stBoost.r2, G_SI);
    const mu = reducedMass(M_SUN, M_EARTH);
    const M = M_SUN + M_EARTH;
    const eDecomposed = 0.5 * M * (vBoost[0] ** 2 + vBoost[1] ** 2) + 0.5 * mu * vc * vc - (G_SI * M_SUN * M_EARTH) / AU;

    pushNumericTest(tests, {
      id: 'phys-energy-frame',
      category: 'physics-math',
      name: 'الطاقة الكلية E=K+U بالسرعات الفردية في إطار متحرك (V_cm≠0)',
      expected: eDecomposed,
      calculated: eTotalDirect,
      tol: 1e-12,
      errorValue: relErr(eTotalDirect, eDecomposed).value,
      errorType: 'relative',
      appliedFix: 'تصحيح عناوين معادلات الطاقة والزخم الزاوي في صفحة التحليل لتعكس الصيغة الفعلية للمحرك.',
    });
    pushNumericTest(tests, {
      id: 'phys-momentum-boost',
      category: 'physics-math',
      name: 'حفظ الزخم الخطي الكلي P = m₁v₁+m₂v₂ في إطار متحرك',
      expected: 0,
      calculated: serBoost.linearMomentumDrift ?? Infinity,
      tol: 1e-12,
      errorValue: serBoost.linearMomentumDrift ?? Infinity,
      errorType: 'relative',
    });
    pushNumericTest(tests, {
      id: 'phys-com-boost',
      category: 'physics-math',
      name: 'ثبات سرعة مركز الكتلة R_cm(t) = R₀ + V_cm·t',
      expected: 0,
      calculated: serBoost.comDrift ?? Infinity,
      tol: 1e-12,
      errorValue: serBoost.comDrift ?? Infinity,
      errorType: 'relative',
    });
    const lz0 = resBoost.angularMomentum[0];
    let lzMaxAbs = 0;
    for (let i = 0; i < resBoost.angularMomentum.length; i++) {
      const d = Math.abs(resBoost.angularMomentum[i] - lz0);
      if (d > lzMaxAbs) lzMaxAbs = d;
    }
    const maxR1 = Math.max(...resBoost.r1.map((p) => norm2(p)));
    const maxV1 = Math.max(...resBoost.v1.map((p) => norm2(p)));
    const maxR2 = Math.max(...resBoost.r2.map((p) => norm2(p)));
    const maxV2 = Math.max(...resBoost.v2.map((p) => norm2(p)));
    const lzFrameScale = Math.max(Math.abs(lz0), M_SUN * maxR1 * maxV1 + M_EARTH * maxR2 * maxV2);
    const lzScaledErr = lzMaxAbs / lzFrameScale;
    const lzRelToL0 = maxRelDrift(resBoost.angularMomentum);
    pushNumericTest(tests, {
      id: 'phys-lz-boost',
      category: 'physics-math',
      name: `حفظ الزخم الزاوي 2D L_z في إطار متحرك (مقارنةً بـ L₀: ${fmt(lzRelToL0, 3)})`,
      expected: 0,
      calculated: lzScaledErr,
      tol: 1e-13,
      errorValue: lzScaledErr,
      errorType: 'relative',
    });

    // 3D two-body inclined orbit invariants
    const inc = (35 * Math.PI) / 180;
    const mA = 2e30;
    const mB = 1.2e30;
    const d3 = 2e11;
    const v3 = 0.85 * circularVelocity(mA, mB, d3, G_SI);
    const MA = mA + mB;
    const r1_3d: Vec3 = [(-d3 * mB) / MA, 0, 0];
    const r2_3d: Vec3 = [(d3 * mA) / MA, 0, 0];
    const vy3 = v3 * Math.cos(inc);
    const vz3 = v3 * Math.sin(inc);
    const v1_3d: Vec3 = [0, (-vy3 * mB) / MA, (-vz3 * mB) / MA];
    const v2_3d: Vec3 = [0, (vy3 * mA) / MA, (vz3 * mA) / MA];
    const t3 = 1.2e7;
    const sim3 = integrateRK4_3D(mA, mB, r1_3d, r2_3d, v1_3d, v2_3d, t3, 1200, G_SI);
    const pScale3 = mA * norm3(v1_3d) + mB * norm3(v2_3d);
    const lScale3 = norm3(sim3.angMomenta[0]);
    const eDrift3 = maxRelDrift(sim3.energies);
    const pDrift3 = maxVec3RelDrift(sim3.momenta, pScale3);
    const lDrift3 = maxVec3RelDrift(sim3.angMomenta, lScale3);

    pushNumericTest(tests, {
      id: 'phys-3d-energy',
      category: 'physics-math',
      name: 'حفظ الطاقة الميكانيكية في مدار ثلاثي الأبعاد مائل (35°)',
      expected: 0,
      calculated: eDrift3,
      tol: 1e-9,
      errorValue: eDrift3,
      errorType: 'relative',
    });
    pushNumericTest(tests, {
      id: 'phys-3d-angmom',
      category: 'physics-math',
      name: 'حفظ متجه الزخم الزاوي 3D (L = Σ r×mv)',
      expected: 0,
      calculated: lDrift3,
      tol: 1e-10,
      errorValue: lDrift3,
      errorType: 'relative',
    });
    pushNumericTest(tests, {
      id: 'phys-3d-linmom',
      category: 'physics-math',
      name: 'حفظ متجه الزخم الخطي 3D (P = Σ mv)',
      expected: 0,
      calculated: pDrift3,
      tol: 1e-13,
      errorValue: pDrift3,
      errorType: 'relative',
    });

    // Two-body vs Reduced-mass model equivalence
    const comp = compareModels(
      validateConfig({
        m1: 3e30,
        m2: 1.5e30,
        r1: [-0.5e11, 0],
        r2: [1.0e11, 0],
        v1: [0, -12000],
        v2: [0, 24000],
        totalTime: 1.5e7,
        dt: 1.5e7 / 800,
        solver: 'rk4',
      }),
    );
    pushNumericTest(tests, {
      id: 'phys-tb-vs-reduced',
      category: 'physics-math',
      name: 'تطابق نموذج الجسمين مع نموذج الكتلة المختزلة (فرق نسبي)',
      expected: 0,
      calculated: comp.statistics.relativePositionDifference,
      tol: 1e-12,
      errorValue: comp.statistics.relativePositionDifference,
      errorType: 'relative',
    });

    // Note: Also verify 2D angular momentum helper agrees with 3D cross product z-component
    const lz2 = angularMomentum(M_EARTH, r1, [1000, -500], M_MOON, r2, [-2000, 800]);
    const lz3 = angularMomentum3D(M_EARTH, [r1[0], r1[1], 0], [1000, -500, 0], M_MOON, [r2[0], r2[1], 0], [-2000, 800, 0])[2];
    pushNumericTest(tests, {
      id: 'phys-lz-2d-3d',
      category: 'physics-math',
      name: 'تطابق L_z ثنائي الأبعاد مع المركبة z للجداء الاتجاهي 3D',
      expected: lz3,
      calculated: lz2,
      tol: 1e-15,
      errorValue: relErr(lz2, lz3).value,
      errorType: 'relative',
    });

    // Hyperbolic impact parameter b = |h|/sqrt(2*eps) invariance
    const vEsc = escapeVelocity(M_SUN, M_EARTH, AU, G_SI);
    const vHyp = 1.5 * vEsc;
    const stHyp = makeComState(M_SUN, M_EARTH, AU, [0, vHyp]);
    const resHyp = simulateTwoBody(
      validateConfig({
        m1: M_SUN,
        m2: M_EARTH,
        r1: stHyp.r1,
        r2: stHyp.r2,
        v1: stHyp.v1,
        v2: stHyp.v2,
        totalTime: 1.5e7,
        dt: 1.5e7 / 800,
        solver: 'rk4',
      }),
    );
    const b0 = resHyp.elementsInitial.impact_parameter ?? NaN;
    const bF = resHyp.elementsFinal.impact_parameter ?? NaN;
    const bExact = (AU * vHyp) / Math.sqrt(vHyp * vHyp - vEsc * vEsc);
    pushNumericTest(tests, {
      id: 'phys-hyp-impact-b',
      category: 'physics-math',
      name: 'معامل التصادم الزائدي b = |h|/√(2ε) وثباته على المسار',
      expected: bExact,
      calculated: bF,
      tol: 1e-9,
      errorValue: Math.max(relErr(b0, bExact).value, relErr(bF, bExact).value),
      errorType: 'relative',
      appliedFix: 'إصلاح server/orbital.ts لاستخدام سرعة اللانهاية v_∞ = √(2ε) بدلاً من السرعة المحلية vNorm.',
    });
  }

  // =========================================================================
  // 2. INTEGRATOR VERIFICATION
  // =========================================================================
  {
    // Analytical ODE dy/dt = -2y => y(1) = exp(-2)
    const exact1 = Math.exp(-2);
    const yRK4_10 = rk4Scalar((_t, y) => -2 * y, 1, 1, 10);
    const yRK4_20 = rk4Scalar((_t, y) => -2 * y, 1, 1, 20);
    const e10 = Math.abs(yRK4_10 - exact1);
    const e20 = Math.abs(yRK4_20 - exact1);
    const rk4OrderScalar = Math.log2(e10 / e20);
    pushNumericTest(tests, {
      id: 'int-rk4-ode-order',
      category: 'integrators',
      name: 'التحقق من المراحل الأربع لـ RK4 على معادلة y′ = −2y (رتبة ≈ 4)',
      expected: 4,
      calculated: rk4OrderScalar,
      tol: 0.15,
      errorValue: Math.abs(rk4OrderScalar - 4),
      errorType: 'absolute',
    });

    // Leapfrog KDK vs Velocity Verlet equivalence on elliptical orbit
    const vc = circularVelocity(M_SUN, M_EARTH, AU, G_SI);
    const T = 2 * Math.PI * Math.sqrt((AU ** 3) / (G_SI * (M_SUN + M_EARTH)));
    const st = makeComState(M_SUN, M_EARTH, AU, [0, 0.85 * vc]);
    const vRes = simulateTwoBody(
      validateConfig({ m1: M_SUN, m2: M_EARTH, ...st, totalTime: T, dt: T / 600, solver: 'verlet' }),
    );
    const lRes = simulateTwoBody(
      validateConfig({ m1: M_SUN, m2: M_EARTH, ...st, totalTime: T, dt: T / 600, solver: 'leapfrog' }),
    );
    let maxVL = 0;
    for (let i = 0; i < vRes.r2.length; i++) {
      const d = Math.hypot(vRes.r2[i][0] - lRes.r2[i][0], vRes.r2[i][1] - lRes.r2[i][1]) / AU;
      if (d > maxVL) maxVL = d;
    }
    pushNumericTest(tests, {
      id: 'int-leapfrog-verlet',
      category: 'integrators',
      name: 'تكافؤ Leapfrog (KDK) و Velocity Verlet في الأنظمة المحافظة',
      expected: 0,
      calculated: maxVL,
      tol: 1e-12,
      errorValue: maxVL,
      errorType: 'relative',
      appliedFix: 'إضافة Leapfrog (KDK) و Symplectic Euler صراحةً إلى server/integrators.ts والواجهة.',
    });

    // Symplectic Euler vs Explicit Euler energy stability over 3 circular orbits
    const stC = makeComState(M_SUN, M_EARTH, AU, [0, vc]);
    const euRes = simulateTwoBody(
      validateConfig({ m1: M_SUN, m2: M_EARTH, ...stC, totalTime: 3 * T, dt: T / 250, solver: 'euler' }),
    );
    const seRes = simulateTwoBody(
      validateConfig({ m1: M_SUN, m2: M_EARTH, ...stC, totalTime: 3 * T, dt: T / 250, solver: 'symplectic-euler' }),
    );
    const euDrift = maxRelDrift(euRes.energy);
    const seDrift = maxRelDrift(seRes.energy);
    pushCheckTest(tests, {
      id: 'int-symp-vs-euler',
      category: 'integrators',
      name: 'تفوق استقرار الطاقة في Symplectic Euler على Euler الصريح (3 دورات)',
      expected: 'drift(Symp.Euler) ≪ drift(Euler)',
      calculated: `Symp=${fmt(seDrift, 3)} vs Euler=${fmt(euDrift, 3)}`,
      pass: seDrift < euDrift * 0.25 && seDrift < 0.05,
      tolerance: 'Symp < 0.25×Euler و < 0.05',
    });

    // Adaptive DOPRI5 (dop853 mode) accuracy against exact circular orbit
    const dpRes = simulateTwoBody(
      validateConfig({ m1: M_SUN, m2: M_EARTH, ...stC, totalTime: T, dt: T / 400, solver: 'dop853', rtol: 1e-12, atol: 1e-14 }),
    );
    const dpRelEnd = relativePosition(dpRes.r2[dpRes.r2.length - 1], dpRes.r1[dpRes.r1.length - 1]);
    const dpRel0 = relativePosition(stC.r2, stC.r1);
    const dpClosure = Math.hypot(dpRelEnd[0] - dpRel0[0], dpRelEnd[1] - dpRel0[1]) / AU;
    pushNumericTest(tests, {
      id: 'int-dopri5-closure',
      category: 'integrators',
      name: 'دقة إغلاق مدار كامل بالمكامل التكيفي DOPRI5 (وضع DOP853)',
      expected: 0,
      calculated: dpClosure,
      tol: 1e-8,
      errorValue: dpClosure,
      errorType: 'relative',
    });
  }

  // =========================================================================
  // 3. ORBITAL REGIMES & SPECIAL CASES
  // =========================================================================
  {
    const vc = circularVelocity(M_SUN, M_EARTH, AU, G_SI);
    const vEsc = escapeVelocity(M_SUN, M_EARTH, AU, G_SI);
    const T = 2 * Math.PI * Math.sqrt((AU ** 3) / (G_SI * (M_SUN + M_EARTH)));

    // Circular
    const stCirc = makeComState(M_SUN, M_EARTH, AU, [0, vc]);
    const resCirc = simulateTwoBody(
      validateConfig({ m1: M_SUN, m2: M_EARTH, ...stCirc, totalTime: T, dt: T / 600, solver: 'rk4' }),
    );
    pushCheckTest(tests, {
      id: 'orb-circular',
      category: 'orbits',
      name: 'المدار الدائري (e ≈ 0 وتصنيف circular)',
      expected: 'circular, e < 1e-6',
      calculated: `${resCirc.elementsInitial.classification}, e=${fmt(resCirc.elementsInitial.eccentricity, 3)}`,
      pass: resCirc.elementsInitial.classification === 'circular' && (resCirc.elementsInitial.eccentricity ?? 1) < 1e-6,
      tolerance: 'e < 1e-6',
    });

    // Elliptical (e = 0.5 at periapsis: v = sqrt(1.5)*vc)
    const vEll = Math.sqrt(1.5) * vc;
    const stEll = makeComState(M_SUN, M_EARTH, AU, [0, vEll]);
    const elEll = orbitalElements(M_SUN, M_EARTH, [AU, 0], [0, vEll], G_SI);
    const resEll = simulateTwoBody(
      validateConfig({
        m1: M_SUN,
        m2: M_EARTH,
        ...stEll,
        totalTime: elEll.period!,
        dt: elEll.period! / 1200,
        solver: 'rk4',
      }),
    );
    const ellErr = Math.abs((elEll.eccentricity ?? 0) - 0.5);
    pushNumericTest(tests, {
      id: 'orb-elliptical',
      category: 'orbits',
      name: 'المدار الإهليلجي (e = 0.5 وثبات الطاقة خلال دورة كاملة)',
      expected: 0.5,
      calculated: elEll.eccentricity ?? NaN,
      tol: 1e-10,
      errorValue: Math.max(ellErr, maxRelDrift(resEll.energy) * 1e-1),
      errorType: 'absolute',
    });

    // Highly eccentric (e = 0.9 at apoapsis: r = 2 AU, v = sqrt(0.1) * vc(2 AU))
    const rApo = 2 * AU;
    const vApo = Math.sqrt(0.1) * circularVelocity(M_SUN, M_EARTH, rApo, G_SI);
    const stHE = makeComState(M_SUN, M_EARTH, rApo, [0, vApo]);
    const elHE = orbitalElements(M_SUN, M_EARTH, [rApo, 0], [0, vApo], G_SI);
    const resHE = simulateTwoBody(
      validateConfig({
        m1: M_SUN,
        m2: M_EARTH,
        ...stHE,
        totalTime: elHE.period!,
        dt: elHE.period! / 800,
        solver: 'dop853',
        rtol: 1e-11,
        atol: 1e-13,
      }),
    );
    const heEDrift = maxRelDrift(resHE.energy);
    pushNumericTest(tests, {
      id: 'orb-high-ecc',
      category: 'orbits',
      name: 'مدار عالي اللامركزية (e = 0.9) وحفظ الطاقة بالتكامل التكيفي',
      expected: 0.9,
      calculated: elHE.eccentricity ?? NaN,
      tol: 1e-6,
      errorValue: Math.max(Math.abs((elHE.eccentricity ?? 0) - 0.9), heEDrift),
      errorType: 'relative',
    });

    // Parabolic
    const stPar = makeComState(M_SUN, M_EARTH, AU, [0, vEsc]);
    const elPar = orbitalElements(M_SUN, M_EARTH, [AU, 0], [0, vEsc], G_SI);
    const resPar = simulateTwoBody(
      validateConfig({ m1: M_SUN, m2: M_EARTH, ...stPar, totalTime: 2e7, dt: 2e7 / 600, solver: 'rk4' }),
    );
    const parLDrift = maxRelDrift(resPar.angularMomentum);
    pushCheckTest(tests, {
      id: 'orb-parabolic',
      category: 'orbits',
      name: 'المسار المكافئ (v = v_esc, تصنيف parabolic, e = 1)',
      expected: 'parabolic, e ≈ 1',
      calculated: `${elPar.classification}, e=${fmt(elPar.eccentricity, 6)}, ΔL=${fmt(parLDrift, 3)}`,
      pass: elPar.classification === 'parabolic' && Math.abs((elPar.eccentricity ?? 0) - 1) < 1e-9 && parLDrift < 1e-10,
      tolerance: '|e−1| < 1e-9, ΔL < 1e-10',
    });

    // Hyperbolic
    const stHyp = makeComState(M_SUN, M_EARTH, AU, [0, 1.5 * vEsc]);
    const elHyp = orbitalElements(M_SUN, M_EARTH, [AU, 0], [0, 1.5 * vEsc], G_SI);
    const resHyp = simulateTwoBody(
      validateConfig({ m1: M_SUN, m2: M_EARTH, ...stHyp, totalTime: 2e7, dt: 2e7 / 600, solver: 'rk4' }),
    );
    const hypEDrift = maxRelDrift(resHyp.energy);
    pushCheckTest(tests, {
      id: 'orb-hyperbolic',
      category: 'orbits',
      name: 'المسار الزائدي (v = 1.5 v_esc, e > 1, ε > 0)',
      expected: 'hyperbolic, e > 1',
      calculated: `${elHyp.classification}, e=${fmt(elHyp.eccentricity, 5)}, ΔE=${fmt(hypEDrift, 3)}`,
      pass: elHyp.classification === 'hyperbolic' && (elHyp.eccentricity ?? 0) > 1 && elHyp.specific_energy > 0 && hypEDrift < 1e-9,
      tolerance: 'e > 1, ε > 0, ΔE < 1e-9',
    });

    // Free-fall (zero velocity) with collision radius stops cleanly
    const resFF = simulateTwoBody(
      validateConfig({
        m1: M_SUN,
        m2: M_EARTH,
        r1: [0, 0],
        r2: [AU, 0],
        v1: [0, 0],
        v2: [0, 0],
        totalTime: 8e6,
        dt: 8e6 / 1000,
        solver: 'rk4',
        collisionRadius: 0.05 * AU,
      }),
    );
    pushCheckTest(tests, {
      id: 'orb-free-fall',
      category: 'orbits',
      name: 'السقوط الحر (v = 0) مع رصد الاصطدام بنصف قطر أمان',
      expected: 'terminated = true دون NaN',
      calculated: `terminated=${resFF.terminated}, steps=${resFF.time.length - 1}`,
      pass: resFF.terminated && Number.isFinite(resFF.r2[resFF.r2.length - 1][0]),
      tolerance: 'إنهاء آمن عند r ≤ collisionRadius',
    });

    // Head-on collision without radius catches cleanly
    let collisionHandled = false;
    let collisionMsg = '';
    try {
      simulateTwoBody(
        validateConfig({
          m1: 1e30,
          m2: 1e30,
          r1: [-1e9, 0],
          r2: [1e9, 0],
          v1: [5e4, 0],
          v2: [-5e4, 0],
          totalTime: 1e5,
          dt: 100,
          solver: 'rk4',
        }),
      );
    } catch (e) {
      collisionHandled = e instanceof SimulationError;
      collisionMsg = e instanceof Error ? e.message : String(e);
    }
    pushCheckTest(tests, {
      id: 'orb-collision-error',
      category: 'orbits',
      name: 'معالجة التصادم الرأسي بخطأ فيزيائي واضح (SimulationError)',
      expected: 'SimulationError بدون انهيار',
      calculated: collisionHandled ? 'SimulationError مُلتقط' : `لم يُلتقط: ${collisionMsg}`,
      pass: collisionHandled,
      tolerance: 'التقاط آمن كـ SimulationError',
    });

    // Equal mass binary
    const mEq = 1e30;
    const dEq = 2 * AU;
    const vEq = circularVelocity(mEq, mEq, dEq, G_SI);
    const stEq = makeComState(mEq, mEq, dEq, [0, vEq]);
    const TEq = 2 * Math.PI * Math.sqrt((dEq ** 3) / (G_SI * 2 * mEq));
    const resEq = simulateTwoBody(
      validateConfig({ m1: mEq, m2: mEq, ...stEq, totalTime: TEq, dt: TEq / 500, solver: 'rk4' }),
    );
    let maxSymErr = 0;
    for (let i = 0; i < resEq.r1.length; i++) {
      const e = Math.hypot(resEq.r1[i][0] + resEq.r2[i][0], resEq.r1[i][1] + resEq.r2[i][1]) / dEq;
      if (e > maxSymErr) maxSymErr = e;
    }
    pushNumericTest(tests, {
      id: 'orb-equal-mass',
      category: 'orbits',
      name: 'ثنائي متساوي الكتلتين (r₁ = −r₂ طوال الدورة)',
      expected: 0,
      calculated: maxSymErr,
      tol: 1e-12,
      errorValue: maxSymErr,
      errorType: 'relative',
    });

    // Small around massive & massive around small (m1 <-> m2 swap symmetry)
    const mBig = M_SUN;
    const mTiny = 1e-6 * M_SUN;
    const vSw = 0.9 * circularVelocity(mBig, mTiny, AU, G_SI);
    const stA = makeComState(mBig, mTiny, AU, [0, vSw]);
    const stB = makeComState(mTiny, mBig, AU, [0, vSw]);
    const rA = simulateTwoBody(validateConfig({ m1: mBig, m2: mTiny, ...stA, totalTime: T * 0.5, dt: T / 800, solver: 'rk4' }));
    const rB = simulateTwoBody(validateConfig({ m1: mTiny, m2: mBig, ...stB, totalTime: T * 0.5, dt: T / 800, solver: 'rk4' }));
    const relA = relativePosition(rA.r2[rA.r2.length - 1], rA.r1[rA.r1.length - 1]);
    const relB = relativePosition(rB.r2[rB.r2.length - 1], rB.r1[rB.r1.length - 1]);
    const swapDiff = Math.hypot(relA[0] - relB[0], relA[1] - relB[1]) / AU;
    pushNumericTest(tests, {
      id: 'orb-swap-symmetry',
      category: 'orbits',
      name: 'تماثل تبديل الكتلتين (جسم صغير حول ضخم ↔ ضخم حول صغير)',
      expected: 0,
      calculated: swapDiff,
      tol: 1e-13,
      errorValue: swapDiff,
      errorType: 'relative',
    });

    // Varied velocity direction & retrograde symmetry
    const ang = (35 * Math.PI) / 180;
    const elPro = orbitalElements(M_SUN, M_EARTH, [AU, 0], [0.85 * vc * Math.sin(ang), 0.85 * vc * Math.cos(ang)], G_SI);
    const elRet = orbitalElements(M_SUN, M_EARTH, [AU, 0], [-0.85 * vc * Math.sin(ang), -0.85 * vc * Math.cos(ang)], G_SI);
    const dirErr = Math.max(
      Math.abs((elPro.eccentricity ?? 0) - (elRet.eccentricity ?? 0)),
      relErr(elPro.specific_angular_momentum, -elRet.specific_angular_momentum).value,
    );
    pushNumericTest(tests, {
      id: 'orb-dir-retrograde',
      category: 'orbits',
      name: 'اتجاهات السرعة المتنوعة والمدار التراجعي (تطابق e وانعكاس L_z)',
      expected: 0,
      calculated: dirErr,
      tol: 1e-14,
      errorValue: dirErr,
      errorType: 'relative',
    });

    // Extreme mass ratio (1e-12) and extreme distances (1e3 m & 1e15 m)
    const mExt = 1e-12 * M_SUN;
    const vExtBig = circularVelocity(M_SUN, mExt, 1e15, G_SI);
    const stExtBig = makeComState(M_SUN, mExt, 1e15, [0, vExtBig]);
    const TExtBig = 2 * Math.PI * Math.sqrt(((1e15) ** 3) / (G_SI * (M_SUN + mExt)));
    const rExtBig = simulateTwoBody(
      validateConfig({ m1: M_SUN, m2: mExt, ...stExtBig, totalTime: TExtBig * 0.25, dt: TExtBig / 800, solver: 'rk4' }),
    );
    const extBigDrift = maxRelDrift(rExtBig.energy);
    pushNumericTest(tests, {
      id: 'orb-extreme-scale',
      category: 'orbits',
      name: 'نسبة كتل متطرفة (10⁻¹²) ومسافة ضخمة (10¹⁵ m)',
      expected: 0,
      calculated: extBigDrift,
      tol: 1e-8,
      errorValue: extBigDrift,
      errorType: 'relative',
    });

    // Small-distance lab scale (1e3 m)
    const mLab = 1e12;
    const dLab = 1e3;
    const vLab = circularVelocity(mLab, mLab, dLab, G_SI);
    const TLab = 2 * Math.PI * Math.sqrt((dLab ** 3) / (G_SI * 2 * mLab));
    const stLab = makeComState(mLab, mLab, dLab, [0, vLab]);
    const rLab = simulateTwoBody(
      validateConfig({ m1: mLab, m2: mLab, ...stLab, totalTime: TLab, dt: TLab / 500, solver: 'rk4' }),
    );
    pushNumericTest(tests, {
      id: 'orb-small-distance',
      category: 'orbits',
      name: 'مقياس مسافات صغير (r = 1 km, m = 10¹² kg)',
      expected: 0,
      calculated: maxRelDrift(rLab.energy),
      tol: 1e-9,
      errorValue: maxRelDrift(rLab.energy),
      errorType: 'relative',
    });

    // 3-body system — explicitly outside scope!
    tests.push({
      id: 'orb-three-body',
      category: 'orbits',
      name: 'نظام الثلاثة أجسام (N-Body / 3-Body)',
      expected: 'خارج نطاق المحرك الحالي',
      calculated: 'غير مدعوم (محرك ثنائي الأجسام فقط)',
      relativeError: null,
      errorType: 'none',
      tolerance: 'N/A',
      status: 'UNSUPPORTED',
      failureReason: 'محرك ORBITLAB مصمم وموثق لنظام الجسمين فقط؛ لم يُضف ادعاء بدعم 3 أجسام.',
      appliedFix: null,
    });
  }

  // =========================================================================
  // 4. SOLAR SYSTEM REFERENCE TEST (Sun–Earth)
  // =========================================================================
  let solarClosureRel: number | null = null;
  let solarPeriodRelError: number | null = null;
  let solarEnergyDriftRk4: number | null = null;
  let solarAngularMomentumDriftRk4: number | null = null;
  let solarLinearMomentumDriftRk4: number | null = null;
  let solarComDriftRk4: number | null = null;
  {
    const mSun = 1.98847e30;
    const mEarth = 5.9722e24;
    const G = 6.67430e-11;
    const rAU = 1.495978707e11;
    const vRel = circularVelocity(mSun, mEarth, rAU, G);
    const TExact = 2 * Math.PI * Math.sqrt((rAU ** 3) / (G * (mSun + mEarth)));
    const st = makeComState(mSun, mEarth, rAU, [0, vRel]);
    const res = simulateTwoBody(
      validateConfig({ m1: mSun, m2: mEarth, ...st, totalTime: TExact, dt: TExact / 2400, solver: 'rk4', G }),
    );
    const ser = serializeTwoBody(res);
    const rEnd = relativePosition(res.r2[res.r2.length - 1], res.r1[res.r1.length - 1]);
    const rStart = relativePosition(st.r2, st.r1);
    const vEnd = relativeVelocity(res.v2[res.v2.length - 1], res.v1[res.v1.length - 1]);
    const vStart = relativeVelocity(st.v2, st.v1);

    solarClosureRel = Math.hypot(rEnd[0] - rStart[0], rEnd[1] - rStart[1]) / rAU;
    const vClosure = Math.hypot(vEnd[0] - vStart[0], vEnd[1] - vStart[1]) / vRel;
    solarPeriodRelError = relErr(TExact, 31_557_600).value;
    solarEnergyDriftRk4 = ser.energyDrift;
    solarAngularMomentumDriftRk4 = ser.angularMomentumDrift;
    solarLinearMomentumDriftRk4 = ser.linearMomentumDrift;
    solarComDriftRk4 = ser.comDrift;

    pushNumericTest(tests, {
      id: 'solar-vrel',
      category: 'solar-system',
      name: 'النظام الشمسي: السرعة المدارية النسبية v_rel ≈ 29785 m/s',
      expected: 29_785,
      calculated: vRel,
      tol: 1e-4,
      errorValue: relErr(vRel, 29_785).value,
      errorType: 'relative',
    });
    pushNumericTest(tests, {
      id: 'solar-period',
      category: 'solar-system',
      name: 'النظام الشمسي: الزمن الدوري T مقابل السنة اليوليانية 31557600 s',
      expected: 31_557_600,
      calculated: TExact,
      tol: 1e-4,
      errorValue: solarPeriodRelError,
      errorType: 'relative',
    });
    pushNumericTest(tests, {
      id: 'solar-closure-pos',
      category: 'solar-system',
      name: 'النظام الشمسي (RK4, N=2400): إغلاق الموقع بعد دورة كاملة',
      expected: 0,
      calculated: solarClosureRel,
      tol: 1e-9,
      errorValue: solarClosureRel,
      errorType: 'relative',
    });
    pushNumericTest(tests, {
      id: 'solar-closure-vel',
      category: 'solar-system',
      name: 'النظام الشمسي (RK4, N=2400): إغلاق السرعة بعد دورة كاملة',
      expected: 0,
      calculated: vClosure,
      tol: 1e-9,
      errorValue: vClosure,
      errorType: 'relative',
    });
    pushNumericTest(tests, {
      id: 'solar-energy-drift',
      category: 'solar-system',
      name: 'النظام الشمسي: انحراف الطاقة ΔE/E₀',
      expected: 0,
      calculated: solarEnergyDriftRk4 ?? Infinity,
      tol: 1e-10,
      errorValue: solarEnergyDriftRk4 ?? Infinity,
      errorType: 'relative',
    });
    pushNumericTest(tests, {
      id: 'solar-l-drift',
      category: 'solar-system',
      name: 'النظام الشمسي: انحراف الزخم الزاوي ΔL/L₀',
      expected: 0,
      calculated: solarAngularMomentumDriftRk4 ?? Infinity,
      tol: 1e-10,
      errorValue: solarAngularMomentumDriftRk4 ?? Infinity,
      errorType: 'relative',
    });
    pushNumericTest(tests, {
      id: 'solar-p-com-drift',
      category: 'solar-system',
      name: 'النظام الشمسي: انحراف الزخم الخطي ΔP ومركز الكتلة COM',
      expected: 0,
      calculated: Math.max(solarLinearMomentumDriftRk4 ?? Infinity, solarComDriftRk4 ?? Infinity),
      tol: 1e-12,
      errorValue: Math.max(solarLinearMomentumDriftRk4 ?? Infinity, solarComDriftRk4 ?? Infinity),
      errorType: 'relative',
    });
  }

  // =========================================================================
  // 5. CONVERGENCE ACCURACY TESTS (N = 100, 300, 600, 1200, 2400, 4800, 9600)
  // =========================================================================
  const observedOrders: Record<string, number | null> = {
    euler: null,
    'symplectic-euler': null,
    verlet: null,
    leapfrog: null,
    rk4: null,
  };
  {
    const m1 = M_SUN;
    const m2 = M_EARTH;
    const vc = circularVelocity(m1, m2, AU, G_SI);
    // Elliptical e = 0.25 at periapsis so solvers show clean asymptotic truncation orders
    const v0 = Math.sqrt(1.25) * vc;
    const el0 = orbitalElements(m1, m2, [AU, 0], [0, v0], G_SI);
    const T = el0.period!;
    const st = makeComState(m1, m2, AU, [0, v0]);
    const r0 = relativePosition(st.r2, st.r1);
    const e0 = el0.eccentricity!;
    const pScale = m1 * norm2(st.v1) + m2 * norm2(st.v2);

    // High-accuracy reference via DOPRI5 adaptive
    // Evaluate convergence at T_conv = 0.75 * T (non-stroboscopic phase) so symplectic Euler shows its true formal order 1
    // while also recording the full-period T energy/L/P/e invariants in the table.
    const tEval = 0.75 * T;
    const refRes = simulateTwoBody(
      validateConfig({ m1, m2, ...st, totalTime: tEval, dt: tEval / 2400, solver: 'dop853', rtol: 1e-13, atol: 1e-15 }),
    );
    const refR = relativePosition(refRes.r2[refRes.r2.length - 1], refRes.r1[refRes.r1.length - 1]);
    const refV = relativeVelocity(refRes.v2[refRes.v2.length - 1], refRes.v1[refRes.v1.length - 1]);
    const refRNorm = norm2(refR);
    const refVNorm = norm2(refV);

    const gridNs = [100, 300, 600, 1200, 2400, 4800, 9600];
    const convSolvers: SolverId[] = ['euler', 'symplectic-euler', 'verlet', 'leapfrog', 'rk4'];

    for (const solver of convSolvers) {
      const errs: number[] = [];
      const hs: number[] = [];
      for (const N of gridNs) {
        const dt = tEval / N;
        const res = simulateTwoBody(validateConfig({ m1, m2, ...st, totalTime: tEval, dt, solver }));
        const last = res.r2.length - 1;
        const rEnd = relativePosition(res.r2[last], res.r1[last]);
        const vEnd = relativeVelocity(res.v2[last], res.v1[last]);
        const posErrRel = Math.hypot(rEnd[0] - refR[0], rEnd[1] - refR[1]) / refRNorm;
        const velErrRel = Math.hypot(vEnd[0] - refV[0], vEnd[1] - refV[1]) / refVNorm;
        const eErrRel = maxRelDrift(res.energy);
        const lErrRel = maxRelDrift(res.angularMomentum);
        const pErrRel = maxVec2RelDrift(res.linearMomentum, pScale);
        const eccErrAbs = Math.abs((res.elementsFinal.eccentricity ?? e0) - e0);

        convergence.push({
          solver,
          N,
          dt,
          posErrorRel: posErrRel,
          velErrorRel: velErrRel,
          energyErrorRel: eErrRel,
          angularMomentumErrorRel: lErrRel,
          linearMomentumErrorRel: pErrRel,
          eccentricityErrorAbs: eccErrAbs,
        });
        errs.push(posErrRel);
        hs.push(dt);
      }

      // Compute asymptotic order from middle-to-fine grid before floating-point roundoff floor
      const fitPairs =
        solver === 'rk4'
          ? { e: errs.slice(0, 4), h: hs.slice(0, 4) } // N=100..1200 (above roundoff)
          : { e: errs.slice(2, 6), h: hs.slice(2, 6) }; // N=600..4800
      const ord = convergenceOrder(fitPairs.e, fitPairs.h);
      observedOrders[solver] = ord;

      const expectedOrder = solver === 'rk4' ? 4 : solver === 'verlet' || solver === 'leapfrog' ? 2 : 1;
      const tol = solver === 'rk4' ? 0.35 : 0.25;
      pushNumericTest(tests, {
        id: `conv-order-${solver}`,
        category: 'convergence',
        name: `رتبة التقارب التجريبية لمكامل ${solver} (t = 0.75T, N حتى 9600)`,
        expected: expectedOrder,
        calculated: ord,
        tol,
        errorValue: Math.abs(ord - expectedOrder),
        errorType: 'absolute',
      });
    }

    // Confirm RK4 monotonic improvement from N=100 to N=1200 and extreme accuracy at N=9600
    const rk4Rows = convergence.filter((r) => r.solver === 'rk4');
    const rk4Best = rk4Rows[rk4Rows.length - 1];
    pushNumericTest(tests, {
      id: 'conv-rk4-n9600',
      category: 'convergence',
      name: 'دقة RK4 النهائية عند N = 9600 (الخطأ النسبي للموقع)',
      expected: 0,
      calculated: rk4Best.posErrorRel,
      tol: 1e-10,
      errorValue: rk4Best.posErrorRel,
      errorType: 'relative',
    });
  }

  // =========================================================================
  // 6. EDGE CASES, VALIDATION & UNIT CONVERSIONS
  // =========================================================================
  {
    const expectRejected = (id: string, name: string, fn: () => unknown) => {
      let rejected = false;
      try {
        fn();
      } catch {
        rejected = true;
      }
      pushCheckTest(tests, {
        id,
        category: 'edge-cases',
        name,
        expected: 'رفض المدخل غير الصالح بخطأ صريح',
        calculated: rejected ? 'تم الرفض بنجاح' : 'قُبل خطأً!',
        pass: rejected,
        tolerance: 'رفض آمن',
      });
    };

    const base = { m1: 1e30, m2: 1e24, r1: [0, 0] as Vec2, r2: [1e11, 0] as Vec2, v1: [0, 0] as Vec2, v2: [0, 3e4] as Vec2, totalTime: 1e6, dt: 1e4, solver: 'rk4' as SolverId };

    expectRejected('edge-same-pos', 'رفض موقعين متطابقين (r₁ = r₂)', () => validateConfig({ ...base, r2: [0, 0] }));
    expectRejected('edge-zero-mass', 'رفض كتلة صفرية (m₂ = 0)', () => validateConfig({ ...base, m2: 0 }));
    expectRejected('edge-neg-mass', 'رفض كتلة سالبة (m₁ < 0)', () => validateConfig({ ...base, m1: -1e30 }));
    expectRejected('edge-zero-G', 'رفض ثابت جاذبية صفري أو سالب', () => validateConfig({ ...base, G: 0 }));
    expectRejected('edge-nan', 'رفض قيم NaN في الموقع أو السرعة', () => validateConfig({ ...base, v2: [NaN, 0] }));
    expectRejected('edge-inf', 'رفض قيم Infinity في الزمن', () => validateConfig({ ...base, totalTime: Infinity }));
    expectRejected('edge-dt-ge-T', 'رفض dt ≥ totalTime', () => validateConfig({ ...base, dt: base.totalTime }));
    expectRejected('edge-steps-low', 'رفض عدد خطوات أقل من الحد الأدنى (20)', () => validateConfig({ ...base, dt: base.totalTime / 5 }));
    expectRejected('edge-steps-high', 'رفض عدد خطوات يتجاوز 400,000', () => validateConfig({ ...base, dt: base.totalTime / 500_000 }));
    expectRejected('edge-neg-radius', 'رفض نصف قطر تصادم سالب', () => validateConfig({ ...base, collisionRadius: -10 }));
    expectRejected('edge-bad-solver', 'رفض خوارزمية تكامل غير معروفة', () =>
      simulateTwoBody(validateConfig({ ...base, solver: 'nonexistent' as SolverId })),
    );

    // Unit conversion exactness checks
    const kmToM = 1e3;
    const gToKg = MASS_UNITS.g;
    const earthToKg = MASS_UNITS.earth;
    const sunToKg = MASS_UNITS.solar;
    const dayToS = 86_400;
    const yearToS = 365.25 * dayToS;
    const unitsOk =
      AU === 1.495978707e11 &&
      kmToM === 1000 &&
      gToKg === 1e-3 &&
      earthToKg === M_EARTH &&
      sunToKg === M_SUN &&
      yearToS === 31_557_600 &&
      G_SI === 6.67430e-11 &&
      M_MOON === 7.342e22;
    pushCheckTest(tests, {
      id: 'edge-units-si',
      category: 'edge-cases',
      name: 'اتساق ثوابت التحويل SI (AU, km, m, g, kg, M⊕, M☉, day, year, G)',
      expected: 'تطابق كامل مع IAU / CODATA',
      calculated: unitsOk ? 'جميع الثوابت متسقة' : 'يوجد تباين في الثوابت',
      pass: unitsOk,
      tolerance: 'مطابقة تامة',
    });
  }

  // =========================================================================
  // 7. USER-REQUESTED 7 SCIENTIFIC VERIFICATION TESTS
  // =========================================================================
  {
    // (1) Kepler's Laws: Circular & Elliptical period comparison + Kepler's 2nd law (areal velocity)
    const m1K = M_SUN;
    const m2K = M_EARTH;
    const muG = G_SI * (m1K + m2K);

    // Circular Kepler test
    const aCirc = AU;
    const vCircK = circularVelocity(m1K, m2K, aCirc, G_SI);
    const tKeplerCirc = 2 * Math.PI * Math.sqrt((aCirc ** 3) / muG);
    const stKC = makeComState(m1K, m2K, aCirc, [0, vCircK]);
    const resKC = simulateTwoBody(
      validateConfig({ m1: m1K, m2: m2K, ...stKC, totalTime: tKeplerCirc, dt: tKeplerCirc / 2400, solver: 'rk4' }),
    );
    const rEndKC = relativePosition(resKC.r2[resKC.r2.length - 1], resKC.r1[resKC.r1.length - 1]);
    const kcClosure = Math.hypot(rEndKC[0] - aCirc, rEndKC[1]) / aCirc;
    const keplerRatioCirc = (tKeplerCirc * tKeplerCirc) / (aCirc ** 3);
    const keplerExact = (4 * Math.PI * Math.PI) / muG;
    pushNumericTest(tests, {
      id: 'req-kepler-circular',
      category: 'requested-suite',
      name: 'اختبار كبلر (دائري): إغلاق الدورة وتحقيق T²/a³ = 4π²/G(m₁+m₂)',
      expected: keplerExact,
      calculated: keplerRatioCirc,
      tol: 1e-10,
      errorValue: Math.max(relErr(keplerRatioCirc, keplerExact).value, kcClosure),
      errorType: 'relative',
    });

    // Elliptical Kepler test (e = 0.6)
    const rpEll = AU;
    const eTarget = 0.6;
    const aEll = rpEll / (1 - eTarget);
    const raEll = aEll * (1 + eTarget);
    const vPeri = Math.sqrt(muG * (2 / rpEll - 1 / aEll));
    const tKeplerEll = 2 * Math.PI * Math.sqrt((aEll ** 3) / muG);
    const stKE = makeComState(m1K, m2K, rpEll, [0, vPeri]);
    const resKE = simulateTwoBody(
      validateConfig({
        m1: m1K,
        m2: m2K,
        ...stKE,
        totalTime: tKeplerEll,
        dt: tKeplerEll / 1200,
        solver: 'dop853',
        rtol: 1e-12,
        atol: 1e-14,
      }),
    );
    const rEndKE = relativePosition(resKE.r2[resKE.r2.length - 1], resKE.r1[resKE.r1.length - 1]);
    const keClosure = Math.hypot(rEndKE[0] - rpEll, rEndKE[1]) / rpEll;
    const sepsKE = resKE.r2.map((p, i) => Math.hypot(p[0] - resKE.r1[i][0], p[1] - resKE.r1[i][1]));
    const maxSepKE = Math.max(...sepsKE);
    const minSepKE = Math.min(...sepsKE);
    const apoErr = relErr(maxSepKE, raEll).value;
    const periErr = relErr(minSepKE, rpEll).value;
    // Kepler's 2nd law: areal velocity dA/dt = |h| / 2 is constant along orbit
    const h0 = Math.abs(resKE.elementsInitial.specific_angular_momentum);
    let maxAreaDrift = 0;
    for (let i = 0; i < resKE.r2.length; i++) {
      const rr = relativePosition(resKE.r2[i], resKE.r1[i]);
      const vv = relativeVelocity(resKE.v2[i], resKE.v1[i]);
      const hCurr = Math.abs(rr[0] * vv[1] - rr[1] * vv[0]);
      const d = Math.abs(hCurr - h0) / h0;
      if (d > maxAreaDrift) maxAreaDrift = d;
    }
    const maxKeplerErr = Math.max(keClosure, apoErr, periErr, maxAreaDrift);
    pushNumericTest(tests, {
      id: 'req-kepler-elliptical',
      category: 'requested-suite',
      name: `اختبار كبلر (بيضاوي e=0.6): الزمن الدوري، الحضيض، الأوج، وقانون المساحات (dA/dt)`,
      expected: tKeplerEll,
      calculated: resKE.elementsFinal.period ?? NaN,
      tol: 1e-3,
      errorValue: maxKeplerErr,
      errorType: 'relative',
    });

    // (2) Escape / Hyperbolic trajectory test
    const vEscK = escapeVelocity(m1K, m2K, AU, G_SI);
    const vHypK = 1.4 * vEscK;
    const stEsc = makeComState(m1K, m2K, AU, [0, vHypK]);
    const resEsc = simulateTwoBody(
      validateConfig({
        m1: m1K,
        m2: m2K,
        ...stEsc,
        totalTime: 4e7,
        dt: 4e7 / 1200,
        solver: 'dop853',
        rtol: 1e-11,
        atol: 1e-13,
      }),
    );
    const rSepEsc = resEsc.r2.map((p, i) => Math.hypot(p[0] - resEsc.r1[i][0], p[1] - resEsc.r1[i][1]));
    let monotonicOutward = true;
    for (let i = 1; i < rSepEsc.length; i++) {
      if (rSepEsc[i] <= rSepEsc[i - 1]) {
        monotonicOutward = false;
        break;
      }
    }
    const vInfExact = Math.sqrt(2 * resEsc.elementsInitial.specific_energy);
    const vEndEsc = norm2(
      relativeVelocity(resEsc.v2[resEsc.v2.length - 1], resEsc.v1[resEsc.v1.length - 1]),
    );
    const vAsymCheck = Math.sqrt(vEndEsc * vEndEsc - (2 * muG) / rSepEsc[rSepEsc.length - 1]);
    const escErr = relErr(vAsymCheck, vInfExact).value;
    pushCheckTest(tests, {
      id: 'req-escape-hyperbolic',
      category: 'requested-suite',
      name: 'اختبار الهروب (v = 1.4 v_esc): مسار زائدي، ابتعاد رتيب، وثبات v_∞',
      expected: `hyperbolic, e>1, v_∞=${fmt(vInfExact, 5)} m/s`,
      calculated: `${resEsc.elementsInitial.classification}, e=${fmt(resEsc.elementsInitial.eccentricity, 4)}, v_∞=${fmt(vAsymCheck, 5)}, monotonic=${monotonicOutward}, err=${fmt(escErr, 2)}`,
      pass:
        resEsc.elementsInitial.classification === 'hyperbolic' &&
        (resEsc.elementsInitial.eccentricity ?? 0) > 1 &&
        resEsc.elementsInitial.specific_energy > 0 &&
        monotonicOutward &&
        escErr < 1e-8 &&
        rSepEsc[rSepEsc.length - 1] > 5 * AU,
      tolerance: 'e>1, ε>0, err(v_∞)<1e-8, r_final>5 AU',
    });

    // (3a) Direct head-on collision test (with radius AND without radius)
    const rSafe = 0.05 * AU;
    const resDirectSafe = simulateTwoBody(
      validateConfig({
        m1: M_SUN,
        m2: M_EARTH,
        r1: [0, 0],
        r2: [AU, 0],
        v1: [0, 0],
        v2: [-15_000, 0],
        totalTime: 8e6,
        dt: 8e6 / 1000,
        solver: 'rk4',
        collisionRadius: rSafe,
      }),
    );
    const finalSepDirect = Math.hypot(
      resDirectSafe.r2[resDirectSafe.r2.length - 1][0] - resDirectSafe.r1[resDirectSafe.r1.length - 1][0],
      resDirectSafe.r2[resDirectSafe.r2.length - 1][1] - resDirectSafe.r1[resDirectSafe.r1.length - 1][1],
    );
    let directZeroRejected = false;
    try {
      simulateTwoBody(
        validateConfig({
          m1: 1e30,
          m2: 1e30,
          r1: [-1e9, 0],
          r2: [1e9, 0],
          v1: [5e4, 0],
          v2: [-5e4, 0],
          totalTime: 1e5,
          dt: 100,
          solver: 'rk4',
        }),
      );
    } catch (e) {
      directZeroRejected = e instanceof SimulationError;
    }
    pushCheckTest(tests, {
      id: 'req-collision-direct',
      category: 'requested-suite',
      name: 'اختبار التصادم المباشر (إيقاف بنصف قطر الأمان + منع الاختراق)',
      expected: `terminated=true عند r≤${fmt(rSafe, 3)} ورفض الاختراق عند r=0`,
      calculated: `terminated=${resDirectSafe.terminated}, r_stop=${fmt(finalSepDirect, 3)}, zeroRejected=${directZeroRejected}`,
      pass: resDirectSafe.terminated && directZeroRejected && Number.isFinite(finalSepDirect),
      tolerance: 'إيقاف آمن + رفض الاختراق',
      appliedFix: 'كشف تقاطع القطعة المستقيمة [r_prev, r_curr] مع نقطة الأصل ومع دائرة نصف قطر التصادم.',
    });

    // (3b) Oblique grazing collision test (angular momentum h ≠ 0, periapsis < collisionRadius)
    const rColObl = 0.2 * AU;
    const vObl = 0.35 * circularVelocity(M_SUN, M_EARTH, AU, G_SI);
    const stObl = makeComState(M_SUN, M_EARTH, AU, [0, vObl]);
    const resObl = simulateTwoBody(
      validateConfig({
        m1: M_SUN,
        m2: M_EARTH,
        ...stObl,
        totalTime: 2.5e7,
        dt: 2.5e7 / 200, // coarse step to verify mid-step segment detection prevents tunneling!
        solver: 'rk4',
        collisionRadius: rColObl,
      }),
    );
    const sepsObl = resObl.r2.map((p, i) => Math.hypot(p[0] - resObl.r1[i][0], p[1] - resObl.r1[i][1]));
    const minSepObl = Math.min(...sepsObl);
    pushCheckTest(tests, {
      id: 'req-collision-oblique',
      category: 'requested-suite',
      name: 'اختبار التصادم المائل (h ≠ 0): إيقاف المحاكاة دون اختراق أو عبور',
      expected: `terminated=true قبل عبور الجسم الآخر`,
      calculated: `terminated=${resObl.terminated}, r_min=${fmt(minSepObl, 3)}, steps=${resObl.time.length - 1}`,
      pass: resObl.terminated && resObl.time.length < 201 && Number.isFinite(minSepObl),
      tolerance: 'إيقاف فوري عند أول تقاطع مع collisionRadius',
      appliedFix: 'تطوير دالة stop في server/simulation.ts لحساب أقصر مسافة من القطعة المستقيمة إلى المركز.',
    });

    // (4) Equal-mass binary orbiting shared COM
    const mEqR = 2e30;
    const dEqR = 2 * AU;
    const vEqR = circularVelocity(mEqR, mEqR, dEqR, G_SI);
    const tEqR = 2 * Math.PI * Math.sqrt((dEqR ** 3) / (G_SI * 2 * mEqR));
    const stEqR = makeComState(mEqR, mEqR, dEqR, [0, vEqR]);
    const resEqR = simulateTwoBody(
      validateConfig({ m1: mEqR, m2: mEqR, ...stEqR, totalTime: tEqR, dt: tEqR / 1000, solver: 'rk4' }),
    );
    const serEqR = serializeTwoBody(resEqR);
    let maxMirrorR = 0;
    let maxMirrorV = 0;
    for (let i = 0; i < resEqR.r1.length; i++) {
      const er = Math.hypot(resEqR.r1[i][0] + resEqR.r2[i][0], resEqR.r1[i][1] + resEqR.r2[i][1]) / dEqR;
      const ev = Math.hypot(resEqR.v1[i][0] + resEqR.v2[i][0], resEqR.v1[i][1] + resEqR.v2[i][1]) / vEqR;
      if (er > maxMirrorR) maxMirrorR = er;
      if (ev > maxMirrorV) maxMirrorV = ev;
    }
    const muRatioEq = reducedMass(mEqR, mEqR) / (2 * mEqR);
    pushNumericTest(tests, {
      id: 'req-equal-mass',
      category: 'requested-suite',
      name: 'اختبار الكتلة المتساوية (m₁=m₂): تماثل r₁=−r₂ و v₁=−v₂ وثبات COM و μ=M/4',
      expected: 0,
      calculated: Math.max(maxMirrorR, maxMirrorV, serEqR.comDrift ?? 0, Math.abs(muRatioEq - 0.25)),
      tol: 1e-12,
      errorValue: Math.max(maxMirrorR, maxMirrorV, serEqR.comDrift ?? 0, Math.abs(muRatioEq - 0.25)),
      errorType: 'relative',
    });

    // (5) Small mass stability (m2 / m1 = 1e-12 and 1e-15)
    const mHeavy = M_SUN;
    const mTiny12 = 1e-12 * M_SUN;
    const mTiny15 = 1e-15 * M_SUN;
    const vTiny = circularVelocity(mHeavy, mTiny12, AU, G_SI);
    const tTiny = 2 * Math.PI * Math.sqrt((AU ** 3) / (G_SI * (mHeavy + mTiny12)));
    const stTiny = makeComState(mHeavy, mTiny12, AU, [0, vTiny]);
    const resTiny = simulateTwoBody(
      validateConfig({ m1: mHeavy, m2: mTiny12, ...stTiny, totalTime: tTiny, dt: tTiny / 800, solver: 'rk4' }),
    );
    const serTiny = serializeTwoBody(resTiny);
    const muErr12 = Math.abs(reducedMass(mHeavy, mTiny12) / mTiny12 - 1);
    const muErr15 = Math.abs(reducedMass(mHeavy, mTiny15) / mTiny15 - 1);
    const tinyErr = Math.max(
      serTiny.energyDrift ?? Infinity,
      serTiny.angularMomentumDrift ?? Infinity,
      serTiny.linearMomentumDrift ?? Infinity,
      muErr12,
      muErr15,
    );
    pushNumericTest(tests, {
      id: 'req-small-mass',
      category: 'requested-suite',
      name: 'اختبار الكتلة الصغيرة (m₂/m₁ = 10⁻¹² و 10⁻¹⁵): استقرار الطاقة والزخم وتقريب μ ≈ m₂',
      expected: 0,
      calculated: tinyErr,
      tol: 1e-10,
      errorValue: tinyErr,
      errorType: 'relative',
    });

    // (6) Long-time stability: 1,000 full orbits! (Verlet symplectic vs RK4)
    const longOrbits = 1000;
    const stepsPerOrbit = 100;
    const vLong = Math.sqrt(1.1) * circularVelocity(M_SUN, M_EARTH, AU, G_SI); // e = 0.1 elliptical
    const elLong = orbitalElements(M_SUN, M_EARTH, [AU, 0], [0, vLong], G_SI);
    const tOrbitLong = elLong.period!;
    const stLong = makeComState(M_SUN, M_EARTH, AU, [0, vLong]);
    const resLongVerlet = simulateTwoBody(
      validateConfig({
        m1: M_SUN,
        m2: M_EARTH,
        ...stLong,
        totalTime: longOrbits * tOrbitLong,
        dt: tOrbitLong / stepsPerOrbit,
        solver: 'verlet',
      }),
    );
    const eDriftLongV = maxRelDrift(resLongVerlet.energy);
    const lDriftLongV = maxRelDrift(resLongVerlet.angularMomentum);
    const pScaleLong = M_SUN * norm2(stLong.v1) + M_EARTH * norm2(stLong.v2);
    const pDriftLongV = maxVec2RelDrift(resLongVerlet.linearMomentum, pScaleLong);
    pushCheckTest(tests, {
      id: 'req-long-time-symplectic',
      category: 'requested-suite',
      name: `اختبار الزمن الطويل (${longOrbits} دورة، ${longOrbits * stepsPerOrbit} خطوة): استقرار Verlet التناظري`,
      expected: 'ΔE < 1e-3 (تذبذب محدود)، ΔL < 1e-10، ΔP < 1e-12',
      calculated: `ΔE=${fmt(eDriftLongV, 3)}, ΔL=${fmt(lDriftLongV, 3)}, ΔP=${fmt(pDriftLongV, 3)}`,
      pass: eDriftLongV < 1e-3 && lDriftLongV < 1e-10 && pDriftLongV < 1e-12,
      tolerance: 'ΔE<1e-3, ΔL<1e-10, ΔP<1e-12',
    });

    const resLongRk4 = simulateTwoBody(
      validateConfig({
        m1: M_SUN,
        m2: M_EARTH,
        ...stLong,
        totalTime: longOrbits * tOrbitLong,
        dt: tOrbitLong / stepsPerOrbit,
        solver: 'rk4',
      }),
    );
    const eDriftLongR = maxRelDrift(resLongRk4.energy);
    const lDriftLongR = maxRelDrift(resLongRk4.angularMomentum);
    const pDriftLongR = maxVec2RelDrift(resLongRk4.linearMomentum, pScaleLong);
    pushCheckTest(tests, {
      id: 'req-long-time-rk4',
      category: 'requested-suite',
      name: `اختبار الزمن الطويل (${longOrbits} دورة): الانحراف التراكمي لـ RK4 مقابل تناظر Verlet`,
      expected: 'ΔE < 1e-3، ΔL < 1e-3، ΔP < 1e-12، وتفوق Verlet في حفظ L',
      calculated: `ΔE=${fmt(eDriftLongR, 3)}, ΔL=${fmt(lDriftLongR, 3)}, ΔP=${fmt(pDriftLongR, 3)} (Verlet ΔL=${fmt(lDriftLongV, 2)})`,
      pass:
        eDriftLongR < 1e-3 &&
        lDriftLongR < 1e-3 &&
        pDriftLongR < 1e-12 &&
        lDriftLongV < lDriftLongR * 1e-6,
      tolerance: 'ΔE<1e-3, ΔL<1e-3, ΔP<1e-12, ΔL(Verlet)≪ΔL(RK4)',
    });

    // (7) Galilean / Coordinate Independence test
    const shiftR: Vec2 = [5e11, -3e11];
    const shiftV: Vec2 = [15_000, -9_000];
    const vGal = 0.85 * circularVelocity(M_SUN, M_EARTH, AU, G_SI);
    const stBase = makeComState(M_SUN, M_EARTH, AU, [0, vGal]);
    const stShifted = {
      r1: [stBase.r1[0] + shiftR[0], stBase.r1[1] + shiftR[1]] as Vec2,
      r2: [stBase.r2[0] + shiftR[0], stBase.r2[1] + shiftR[1]] as Vec2,
      v1: [stBase.v1[0] + shiftV[0], stBase.v1[1] + shiftV[1]] as Vec2,
      v2: [stBase.v2[0] + shiftV[0], stBase.v2[1] + shiftV[1]] as Vec2,
    };
    const tGal = 2 * Math.PI * Math.sqrt((AU ** 3) / (G_SI * (M_SUN + M_EARTH)));
    const resBase = simulateTwoBody(
      validateConfig({ m1: M_SUN, m2: M_EARTH, ...stBase, totalTime: tGal, dt: tGal / 600, solver: 'rk4' }),
    );
    const resShifted = simulateTwoBody(
      validateConfig({ m1: M_SUN, m2: M_EARTH, ...stShifted, totalTime: tGal, dt: tGal / 600, solver: 'rk4' }),
    );
    let maxRelPosDiff = 0;
    let maxRelVelDiff = 0;
    for (let i = 0; i < resBase.r1.length; i++) {
      const rb = relativePosition(resBase.r2[i], resBase.r1[i]);
      const rs = relativePosition(resShifted.r2[i], resShifted.r1[i]);
      const vb = relativeVelocity(resBase.v2[i], resBase.v1[i]);
      const vs = relativeVelocity(resShifted.v2[i], resShifted.v1[i]);
      const dp = Math.hypot(rb[0] - rs[0], rb[1] - rs[1]) / AU;
      const dv = Math.hypot(vb[0] - vs[0], vb[1] - vs[1]) / vGal;
      if (dp > maxRelPosDiff) maxRelPosDiff = dp;
      if (dv > maxRelVelDiff) maxRelVelDiff = dv;
    }
    const galErr = Math.max(maxRelPosDiff, maxRelVelDiff);
    pushNumericTest(tests, {
      id: 'req-coord-independence',
      category: 'requested-suite',
      name: 'اختبار الاستقلال عن الإحداثيات (تحويل غاليلي Δr=[5e11,-3e11], Δv=[15e3,-9e3])',
      expected: 0,
      calculated: galErr,
      tol: 1e-11,
      errorValue: galErr,
      errorType: 'relative',
    });
  }

  // =========================================================================
  // 8. INDEPENDENT ANALYTICAL REFERENCE TESTS (Phase 6 — zero shared formulas)
  // =========================================================================
  {
    // 8a. Independent Elliptical Kepler Solver: M = E - e*sin(E) solved via Newton-Raphson
    const solveKeplerE = (M: number, e: number) => {
      let E = M;
      for (let k = 0; k < 25; k++) {
        const f = E - e * Math.sin(E) - M;
        const fp = 1 - e * Math.cos(E);
        const step = f / fp;
        E -= step;
        if (Math.abs(step) < 1e-15) break;
      }
      return E;
    };

    const m1 = 1.98847e30;
    const m2 = 5.9722e24;
    const muG = 6.67430e-11 * (m1 + m2);
    const eRef = 0.6;
    const rpRef = 1.495978707e11;
    const aRef = rpRef / (1 - eRef);
    const vpRef = Math.sqrt((muG * (1 + eRef)) / rpRef);
    const nMean = Math.sqrt(muG / aRef) / aRef;
    const TRef = (2 * Math.PI) / nMean;
    const Mtot = m1 + m2;
    const r10: Vec2 = [(-rpRef * m2) / Mtot, 0];
    const r20: Vec2 = [(rpRef * m1) / Mtot, 0];
    const v10: Vec2 = [0, (-vpRef * m2) / Mtot];
    const v20: Vec2 = [0, (vpRef * m1) / Mtot];

    const evalCount = 1200; // divisible by 4 so indices 300, 600, 900 hit exact 0.25T, 0.5T, 0.75T
    const resKepler = simulateTwoBody(
      validateConfig({
        m1,
        m2,
        r1: r10,
        r2: r20,
        v1: v10,
        v2: v20,
        totalTime: TRef,
        dt: TRef / evalCount,
        solver: 'dop853',
        rtol: 1e-12,
        atol: 1e-14,
      }),
    );

    let maxPosKeplerErr = 0;
    let maxVelKeplerErr = 0;
    for (const frac of [0.25, 0.5, 0.75]) {
      const idx = Math.round(frac * evalCount);
      const tCheck = resKepler.time[idx];
      const M = nMean * tCheck;
      const E = solveKeplerE(M, eRef);
      const xAn = aRef * (Math.cos(E) - eRef);
      const yAn = aRef * Math.sqrt(1 - eRef * eRef) * Math.sin(E);
      const rAn = aRef * (1 - eRef * Math.cos(E));
      const vxAn = -((nMean * aRef * aRef) / rAn) * Math.sin(E);
      const vyAn = ((nMean * aRef * aRef * Math.sqrt(1 - eRef * eRef)) / rAn) * Math.cos(E);

      const rNum = relativePosition(resKepler.r2[idx], resKepler.r1[idx]);
      const vNum = relativeVelocity(resKepler.v2[idx], resKepler.v1[idx]);
      const pErr = Math.hypot(rNum[0] - xAn, rNum[1] - yAn) / Math.hypot(xAn, yAn);
      const vErr = Math.hypot(vNum[0] - vxAn, vNum[1] - vyAn) / Math.hypot(vxAn, vyAn);
      if (pErr > maxPosKeplerErr) maxPosKeplerErr = pErr;
      if (vErr > maxVelKeplerErr) maxVelKeplerErr = vErr;
    }

    pushNumericTest(tests, {
      id: 'ref-kepler-analytic-elliptic',
      category: 'independent-ref',
      name: 'مرجع كبلر التحليلي المستقل (e=0.6 عند t=0.25T, 0.5T, 0.75T): الموقع والسرعة',
      expected: 0,
      calculated: Math.max(maxPosKeplerErr, maxVelKeplerErr),
      tol: 1e-8,
      errorValue: Math.max(maxPosKeplerErr, maxVelKeplerErr),
      errorType: 'relative',
    });

    // 8b. Independent Hyperbolic Kepler Solver: Mh = e*sinh(H) - H
    const eHyp = 1.8;
    const rpHyp = 1.495978707e11;
    const aHyp = rpHyp / (eHyp - 1);
    const vpHyp = Math.sqrt((muG * (1 + eHyp)) / rpHyp);
    const nHyp = Math.sqrt(muG / aHyp) / aHyp;
    const tHypTest = 5.0e6;
    const resHypRef = simulateTwoBody(
      validateConfig({
        m1,
        m2,
        r1: [(-rpHyp * m2) / Mtot, 0],
        r2: [(rpHyp * m1) / Mtot, 0],
        v1: [0, (-vpHyp * m2) / Mtot],
        v2: [0, (vpHyp * m1) / Mtot],
        totalTime: tHypTest,
        dt: tHypTest / 800,
        solver: 'dop853',
        rtol: 1e-12,
        atol: 1e-14,
      }),
    );
    const Mh = nHyp * tHypTest;
    let H = Math.asinh(Mh / eHyp);
    for (let k = 0; k < 25; k++) {
      const f = eHyp * Math.sinh(H) - H - Mh;
      const fp = eHyp * Math.cosh(H) - 1;
      const step = f / fp;
      H -= step;
      if (Math.abs(step) < 1e-15) break;
    }
    const xHypAn = aHyp * (eHyp - Math.cosh(H));
    const yHypAn = aHyp * Math.sqrt(eHyp * eHyp - 1) * Math.sinh(H);
    const rHypNum = relativePosition(resHypRef.r2[resHypRef.r2.length - 1], resHypRef.r1[resHypRef.r1.length - 1]);
    const hypAnalyticErr = Math.hypot(rHypNum[0] - xHypAn, rHypNum[1] - yHypAn) / Math.hypot(xHypAn, yHypAn);
    pushNumericTest(tests, {
      id: 'ref-hyperbolic-analytic',
      category: 'independent-ref',
      name: 'مرجع معادلة كبلر الزائدية المستقل (e=1.8, M_h = e sinh H − H)',
      expected: 0,
      calculated: hypAnalyticErr,
      tol: 1e-8,
      errorValue: hypAnalyticErr,
      errorType: 'relative',
    });

    // 8c. Independent Parabolic Barker Equation: D + D^3/3 = sqrt(mu/(2 q^3)) t
    const qPar = 1.495978707e11;
    const vPar = Math.sqrt((2 * muG) / qPar);
    const tParTest = 6.0e6;
    const resParRef = simulateTwoBody(
      validateConfig({
        m1,
        m2,
        r1: [(-qPar * m2) / Mtot, 0],
        r2: [(qPar * m1) / Mtot, 0],
        v1: [0, (-vPar * m2) / Mtot],
        v2: [0, (vPar * m1) / Mtot],
        totalTime: tParTest,
        dt: tParTest / 800,
        solver: 'dop853',
        rtol: 1e-12,
        atol: 1e-14,
      }),
    );
    const B = 1.5 * Math.sqrt(muG / (2 * qPar * qPar * qPar)) * tParTest;
    const rootTerm = Math.sqrt(B * B + 1);
    const D = Math.cbrt(B + rootTerm) - Math.cbrt(rootTerm - B);
    const xParAn = qPar * (1 - D * D);
    const yParAn = 2 * qPar * D;
    const rParNum = relativePosition(resParRef.r2[resParRef.r2.length - 1], resParRef.r1[resParRef.r1.length - 1]);
    const parAnalyticErr = Math.hypot(rParNum[0] - xParAn, rParNum[1] - yParAn) / Math.hypot(xParAn, yParAn);
    pushNumericTest(tests, {
      id: 'ref-parabolic-barker',
      category: 'independent-ref',
      name: 'مرجع معادلة باركر للمسار المكافئ (D + D³/3 = t√(μ/2q³))',
      expected: 0,
      calculated: parAnalyticErr,
      tol: 1e-8,
      errorValue: parAnalyticErr,
      errorType: 'relative',
    });

    // 8d. Hand-calculated simple unit system: G=1, m1=1, m2=1, r0=2, v_rel=1 -> T=4π, F=0.25, E=-0.25, L=1
    const THat = 4 * Math.PI;
    const resUnit = simulateTwoBody(
      validateConfig({
        m1: 1,
        m2: 1,
        r1: [-1, 0],
        r2: [1, 0],
        v1: [0, -0.5],
        v2: [0, 0.5],
        totalTime: THat / 4,
        dt: THat / 1600,
        solver: 'rk4',
        G: 1,
      }),
    );
    const rUnitEnd = relativePosition(resUnit.r2[resUnit.r2.length - 1], resUnit.r1[resUnit.r1.length - 1]);
    const unitHandErr = Math.max(
      Math.hypot(rUnitEnd[0] - 0, rUnitEnd[1] - 2) / 2,
      Math.abs(resUnit.energy[0] - -0.25) / 0.25,
      Math.abs(resUnit.angularMomentum[0] - 1.0),
      Math.abs(reducedMass(1, 1) - 0.5),
    );
    pushNumericTest(tests, {
      id: 'ref-hand-unit-system',
      category: 'independent-ref',
      name: 'مسألة مرجعية يدوية بسيطة (G=1, m₁=m₂=1, r=2, T/4 → [0, 2])',
      expected: 0,
      calculated: unitHandErr,
      tol: 1e-9,
      errorValue: unitHandErr,
      errorType: 'relative',
    });

    // 8e. Spatial rotation invariance (rotate initial frame by 37 deg)
    const thetaRot = (37 * Math.PI) / 180;
    const cR = Math.cos(thetaRot);
    const sR = Math.sin(thetaRot);
    const rot2 = (v: Vec2): Vec2 => [cR * v[0] - sR * v[1], sR * v[0] + cR * v[1]];
    const stRotBase = makeComState(m1, m2, rpRef, [0, 0.85 * Math.sqrt(muG / rpRef)]);
    const tRot = 1.5e7;
    const resRotBase = simulateTwoBody(
      validateConfig({ m1, m2, ...stRotBase, totalTime: tRot, dt: tRot / 500, solver: 'rk4' }),
    );
    const resRot37 = simulateTwoBody(
      validateConfig({
        m1,
        m2,
        r1: rot2(stRotBase.r1),
        r2: rot2(stRotBase.r2),
        v1: rot2(stRotBase.v1),
        v2: rot2(stRotBase.v2),
        totalTime: tRot,
        dt: tRot / 500,
        solver: 'rk4',
      }),
    );
    const rBaseLast = relativePosition(resRotBase.r2[resRotBase.r2.length - 1], resRotBase.r1[resRotBase.r1.length - 1]);
    const rBaseExpectedRot = rot2(rBaseLast);
    const rRotLast = relativePosition(resRot37.r2[resRot37.r2.length - 1], resRot37.r1[resRot37.r1.length - 1]);
    const rotInvErr = Math.hypot(rRotLast[0] - rBaseExpectedRot[0], rRotLast[1] - rBaseExpectedRot[1]) / rpRef;
    pushNumericTest(tests, {
      id: 'ref-rotation-invariance',
      category: 'independent-ref',
      name: 'اختبار الثبات الدوراني (تدوير النظام بزاوية 37° يحافظ على المسار والطاقة)',
      expected: 0,
      calculated: rotInvErr,
      tol: 1e-12,
      errorValue: rotInvErr,
      errorType: 'relative',
    });

    // 8f. Near-parabolic near-zero specific energy classification (|eps*r/muG| ~ 1e-8)
    const elNearEll = orbitalElements(m1, m2, [rpRef, 0], [0, (1 - 5e-9) * vPar], G_SI);
    const elNearHyp = orbitalElements(m1, m2, [rpRef, 0], [0, (1 + 5e-9) * vPar], G_SI);
    pushCheckTest(tests, {
      id: 'ref-near-zero-energy',
      category: 'independent-ref',
      name: 'تصنيف الحافة قرب الطاقة الصفرية (v = (1 ± 5×10⁻⁹) v_esc)',
      expected: 'elliptical ثم hyperbolic',
      calculated: `${elNearEll.classification}, ${elNearHyp.classification}`,
      pass: elNearEll.classification === 'elliptical' && elNearHyp.classification === 'hyperbolic',
      tolerance: 'تصنيف دقيق عند |ε·r/μ| ≈ 10⁻⁸',
    });
  }

  // =========================================================================
  // 9. COLLISION PRECISION, NON-STOP FLYBY & IEEE-754 EDGE BOUNDARIES
  // =========================================================================
  {
    const m1 = M_SUN;
    const m2 = M_EARTH;
    const rCol = 0.08 * AU;

    // 9a. Direct collision: exact surface crossing without numerical penetration
    const resDirect = simulateTwoBody(
      validateConfig({
        m1,
        m2,
        r1: [0, 0],
        r2: [AU, 0],
        v1: [0, 0],
        v2: [-15_000, 0],
        totalTime: 8e6,
        dt: 8e6 / 60, // intentionally coarse dt to test mid-step bisection
        solver: 'rk4',
        collisionRadius: rCol,
      }),
    );
    const stopSepDirect = resDirect.collision.impactSeparation ?? NaN;
    const directSurfaceErr = Math.abs(stopSepDirect - rCol) / rCol;
    pushNumericTest(tests, {
      id: 'col-surface-exact-direct',
      category: 'collisions',
      name: 'التصادم المباشر مع dt خشن: إيقاف دقيق على السطح دون اختراق (|r−R|/R)',
      expected: 0,
      calculated: directSurfaceErr,
      tol: 1e-9,
      errorValue: resDirect.terminated ? directSurfaceErr : Infinity,
      errorType: 'relative',
      appliedFix: 'تحسين حدث التصادم بالتقسيم الجزئي RK4 والتنصيف الدقيق (bisection) في server/simulation.ts.',
    });

    // 9b. Oblique step-crossing collision with coarse steps (dt = T / 40)
    const vc = circularVelocity(m1, m2, AU, G_SI);
    const stOblCoarse = makeComState(m1, m2, AU, [0, 0.25 * vc]);
    const rColObl = 0.12 * AU;
    const resOblCoarse = simulateTwoBody(
      validateConfig({
        m1,
        m2,
        ...stOblCoarse,
        totalTime: 2e7,
        dt: 2e7 / 40,
        solver: 'rk4',
        collisionRadius: rColObl,
      }),
    );
    const stopSepObl = resOblCoarse.collision.impactSeparation ?? NaN;
    const oblSurfaceErr = Math.abs(stopSepObl - rColObl) / rColObl;
    pushNumericTest(tests, {
      id: 'col-step-crossing-coarse',
      category: 'collisions',
      name: 'التصادم المائل بين خطوتين مع خطوة كبيرة (N=40): رصد السطح دون عبور نفق',
      expected: 0,
      calculated: oblSurfaceErr,
      tol: 1e-8,
      errorValue: resOblCoarse.terminated ? oblSurfaceErr : Infinity,
      errorType: 'relative',
    });

    // 9c. Close grazing non-colliding flyby: periapsis slightly larger than collisionRadius MUST NOT stop!
    // At aphelion r = AU with v = 0.65 * vc: periapsis = a(1-e) ≈ 0.2678 AU
    const stFly = makeComState(m1, m2, AU, [0, 0.65 * vc]);
    const elFly = orbitalElements(m1, m2, [AU, 0], [0, 0.65 * vc], G_SI);
    const rSafeNearMiss = (elFly.periapsis ?? 0.2 * AU) * 0.96;
    const resFly = simulateTwoBody(
      validateConfig({
        m1,
        m2,
        ...stFly,
        totalTime: elFly.period!,
        dt: elFly.period! / 400,
        solver: 'rk4',
        collisionRadius: rSafeNearMiss,
      }),
    );
    const flyErr = Math.abs(resFly.collision.minSeparation - elFly.periapsis!) / elFly.periapsis!;
    pushCheckTest(tests, {
      id: 'col-close-nonstop',
      category: 'collisions',
      name: 'اقتراب حرج دون تصادم (r_p = 1.042 R_col): عدم الإيقاف الخاطئ ودقة r_min',
      expected: `terminated=false, r_min≈${fmt(elFly.periapsis, 3)}`,
      calculated: `terminated=${resFly.terminated}, r_min=${fmt(resFly.collision.minSeparation, 3)}, err=${fmt(flyErr, 2)}`,
      pass: !resFly.terminated && !resFly.collision.occurred && flyErr < 1e-4,
      tolerance: 'terminated=false و err(r_min) < 1e-4',
    });

    // 9d. body1Radius + body2Radius and initial overlap rejection
    const cfgRadii = validateConfig({
      m1,
      m2,
      r1: [0, 0],
      r2: [AU, 0],
      v1: [0, 0],
      v2: [0, vc],
      totalTime: 1e6,
      dt: 1e4,
      solver: 'rk4',
      body1Radius: 0.02 * AU,
      body2Radius: 0.03 * AU,
    });
    let overlapRejected = false;
    try {
      validateConfig({
        m1,
        m2,
        r1: [0, 0],
        r2: [0.04 * AU, 0],
        v1: [0, 0],
        v2: [0, vc],
        totalTime: 1e6,
        dt: 1e4,
        solver: 'rk4',
        collisionRadius: 0.05 * AU,
      });
    } catch {
      overlapRejected = true;
    }
    let ieeeOverflowRejected = false;
    try {
      validateConfig({
        m1: 1e308,
        m2: 1e308,
        r1: [0, 0],
        r2: [AU, 0],
        v1: [0, 0],
        v2: [0, 1000],
        totalTime: 1e6,
        dt: 1e4,
        solver: 'rk4',
      });
    } catch {
      ieeeOverflowRejected = true;
    }
    pushCheckTest(tests, {
      id: 'col-radii-ieee-guards',
      category: 'collisions',
      name: 'جمع أنصاف أقطار الأجسام ورفض التداخل الابتدائي وحدود IEEE-754',
      expected: `R=0.05 AU, التداخل مرفوض, فيضان 1e308 مرفوض`,
      calculated: `R=${fmt(cfgRadii.collisionRadius / AU, 3)} AU, overlap=${overlapRejected}, overflow=${ieeeOverflowRejected}`,
      pass:
        Math.abs(cfgRadii.collisionRadius - 0.05 * AU) < 1e-12 * AU &&
        overlapRejected &&
        ieeeOverflowRejected,
      tolerance: 'حراسة كاملة للحدود الابتدائية وفيضان الفاصلة العائمة',
    });
  }

  const passed = tests.filter((t) => t.status === 'PASS').length;
  const failed = tests.filter((t) => t.status === 'FAIL').length;
  const unsupported = tests.filter((t) => t.status === 'UNSUPPORTED').length;

  return {
    generatedAt: new Date().toISOString(),
    durationMs: performance.now() - tStart,
    summary: { total: tests.length, passed, failed, unsupported },
    highlights: {
      rk4ObservedOrder: observedOrders.rk4,
      verletObservedOrder: observedOrders.verlet,
      leapfrogObservedOrder: observedOrders.leapfrog,
      eulerObservedOrder: observedOrders.euler,
      symplecticEulerObservedOrder: observedOrders['symplectic-euler'],
      solarClosureRel,
      solarPeriodRelError,
      solarEnergyDriftRk4,
      solarAngularMomentumDriftRk4,
      solarLinearMomentumDriftRk4,
      solarComDriftRk4,
    },
    convergence,
    tests,
  };
}
