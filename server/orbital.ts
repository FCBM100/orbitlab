import { G_SI } from './constants.ts';
import { norm2, specificAngularMomentum, specificEnergy, type Vec2 } from './twobody.ts';

export interface OrbitalElements {
  classification: string;
  specific_energy: number;
  specific_angular_momentum: number;
  semi_major_axis: number | null;
  eccentricity: number | null;
  periapsis: number | null;
  apoapsis: number | null;
  period: number | null;
  impact_parameter: number | null;
}

export function circularVelocity(m1: number, m2: number, r: number, G = G_SI): number {
  return Math.sqrt((G * (m1 + m2)) / r);
}

export function escapeVelocity(m1: number, m2: number, r: number, G = G_SI): number {
  return Math.sqrt((2.0 * G * (m1 + m2)) / r);
}

export function classifyOrbit(specificEnergyParam: number, eccentricity: number, tol = 1e-9): string {
  if (Math.abs(specificEnergyParam) <= tol) return 'parabolic';
  if (specificEnergyParam < 0.0) {
    return eccentricity < 1e-6 ? 'circular' : 'elliptical';
  }
  return 'hyperbolic';
}

export function orbitalElements(m1: number, m2: number, r: Vec2, v: Vec2, G = G_SI): OrbitalElements {
  const rNorm = norm2(r);
  const vNorm = norm2(v);
  const muG = G * (m1 + m2);
  if (!Number.isFinite(rNorm) || rNorm <= 0 || !Number.isFinite(muG) || muG <= 0) {
    throw new Error('Invalid orbital state: rNorm and G*(m1+m2) must be positive and finite.');
  }
  const eps = specificEnergy(m1, m2, r, v, G);
  const h = specificAngularMomentum(r, v);

  let eccentricity: number;
  if (Math.abs(h) < 1e-14 * Math.max(1.0, rNorm * vNorm)) {
    eccentricity = 1.0;
  } else {
    eccentricity = Math.sqrt(Math.max(0.0, 1.0 + (2.0 * eps * h * h) / (muG * muG)));
  }

  const classification = classifyOrbit((eps * rNorm) / muG, eccentricity, 1e-10);

  let a: number | null = null;
  let period: number | null = null;
  let periapsis: number | null = null;
  let apoapsis: number | null = null;
  let impact: number | null = null;

  if (classification === 'circular' || classification === 'elliptical') {
    a = -muG / (2.0 * eps);
    period = 2.0 * Math.PI * a * Math.sqrt(a / muG);
    periapsis = a * (1.0 - eccentricity);
    apoapsis = a * (1.0 + eccentricity);
  } else if (classification === 'parabolic') {
    periapsis = (h * h) / (2.0 * muG);
  } else {
    a = -muG / (2.0 * eps);
    periapsis = eccentricity > 0 ? (h * h) / (muG * (1.0 + eccentricity)) : null;
    const vInf = Math.sqrt(2.0 * eps);
    impact = vInf > 0 ? Math.abs(h) / vInf : 0;
  }

  return {
    classification,
    specific_energy: eps,
    specific_angular_momentum: h,
    semi_major_axis: a,
    eccentricity,
    periapsis,
    apoapsis,
    period,
    impact_parameter: impact,
  };
}
