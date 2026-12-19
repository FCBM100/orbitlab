import { G_SI } from './constants.ts';

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

export function hypot2(x: number, y: number): number {
  const ax = x < 0 ? -x : x;
  const ay = y < 0 ? -y : y;
  const m = ax > ay ? ax : ay;
  if (m === 0) return 0;
  if (m > 1e-150 && m < 1e150) return Math.sqrt(x * x + y * y);
  return Math.hypot(x, y);
}

export function norm2(v: Vec2): number {
  return hypot2(v[0], v[1]);
}

export function norm3(v: Vec3): number {
  const ax = v[0] < 0 ? -v[0] : v[0];
  const ay = v[1] < 0 ? -v[1] : v[1];
  const az = v[2] < 0 ? -v[2] : v[2];
  const m = ax > ay ? (ax > az ? ax : az) : (ay > az ? ay : az);
  if (m === 0) return 0;
  if (m > 1e-150 && m < 1e150) return Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  return Math.hypot(v[0], v[1], v[2]);
}

export function dot2(a: Vec2, b: Vec2): number {
  return a[0] * b[0] + a[1] * b[1];
}

export function dot3(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross3(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function reducedMass(m1: number, m2: number): number {
  if (!Number.isFinite(m1) || !Number.isFinite(m2) || m1 <= 0 || m2 <= 0) {
    throw new Error('Masses must be strictly positive.');
  }
  const small = Math.min(m1, m2);
  const large = Math.max(m1, m2);
  // Overflow-safe form: mu = small / (1 + small / large)
  return small / (1.0 + small / large);
}

export function totalMass(m1: number, m2: number): number {
  if (!Number.isFinite(m1) || !Number.isFinite(m2) || m1 <= 0 || m2 <= 0) {
    throw new Error('Masses must be strictly positive.');
  }
  return m1 + m2;
}

export function reducedMassRatio(m1: number, m2: number): number {
  const small = Math.min(m1, m2);
  const large = Math.max(m1, m2);
  const q = small / large;
  return q / ((1.0 + q) * (1.0 + q));
}

export function centerOfMass(m1: number, r1: Vec2, m2: number, r2: Vec2): Vec2 {
  const M = m1 + m2;
  if (Number.isFinite(M) && M > 0) {
    return [(m1 * r1[0] + m2 * r2[0]) / M, (m1 * r1[1] + m2 * r2[1]) / M];
  }
  const small = Math.min(m1, m2);
  const large = Math.max(m1, m2);
  const q = small / large;
  const fSmall = q / (1.0 + q);
  const fLarge = 1.0 / (1.0 + q);
  const w1 = m1 <= m2 ? fSmall : fLarge;
  const w2 = m1 <= m2 ? fLarge : fSmall;
  return [w1 * r1[0] + w2 * r2[0], w1 * r1[1] + w2 * r2[1]];
}

export function linearMomentum(m1: number, v1: Vec2, m2: number, v2: Vec2): Vec2 {
  return [m1 * v1[0] + m2 * v2[0], m1 * v1[1] + m2 * v2[1]];
}

export function separation(r1: Vec2, r2: Vec2): number {
  return hypot2(r1[0] - r2[0], r1[1] - r2[1]);
}

export function relativePosition(r1: Vec2, r2: Vec2): Vec2 {
  return [r1[0] - r2[0], r1[1] - r2[1]];
}

export function relativeVelocity(v1: Vec2, v2: Vec2): Vec2 {
  return [v1[0] - v2[0], v1[1] - v2[1]];
}

export function gravitationalForceMagnitude(m1: number, m2: number, r: number, G = G_SI): number {
  if (!Number.isFinite(r) || r <= 0) throw new Error('Separation must be positive.');
  const direct = (G * m1 * m2) / (r * r);
  if (Number.isFinite(direct) && direct > 0) return direct;
  return G * (m1 / r) * (m2 / r);
}

export function accelMagOverDistSq(G: number, mass: number, r: number): number {
  const rInv = 1.0 / r;
  const r2Inv = rInv * rInv;
  if (Number.isFinite(r2Inv) && r2Inv > 0) {
    const direct = G * mass * r2Inv;
    if (Number.isFinite(direct)) return direct;
  }
  return G * (mass * rInv) * rInv;
}

export function gravitationalAccelerations(
  m1: number,
  m2: number,
  r1: Vec2,
  r2: Vec2,
  G = G_SI,
): [Vec2, Vec2] {
  const dx = r2[0] - r1[0];
  const dy = r2[1] - r1[1];
  const r = hypot2(dx, dy);
  if (!Number.isFinite(r) || r <= 0) throw new Error('Bodies occupy the same position; acceleration is undefined.');
  const ux = dx / r;
  const uy = dy / r;
  const mag1 = accelMagOverDistSq(G, m2, r);
  const mag2 = accelMagOverDistSq(G, m1, r);
  const a1: Vec2 = [mag1 * ux, mag1 * uy];
  const a2: Vec2 = [-mag2 * ux, -mag2 * uy];
  return [a1, a2];
}

export function gravitationalAccelerations3D(
  m1: number,
  m2: number,
  r1: Vec3,
  r2: Vec3,
  G = G_SI,
): [Vec3, Vec3] {
  const dx = r2[0] - r1[0];
  const dy = r2[1] - r1[1];
  const dz = r2[2] - r1[2];
  const r = Math.hypot(dx, dy, dz);
  if (!Number.isFinite(r) || r <= 0) throw new Error('Bodies occupy the same position; acceleration is undefined.');
  const ux = dx / r;
  const uy = dy / r;
  const uz = dz / r;
  const mag1 = accelMagOverDistSq(G, m2, r);
  const mag2 = accelMagOverDistSq(G, m1, r);
  const a1: Vec3 = [mag1 * ux, mag1 * uy, mag1 * uz];
  const a2: Vec3 = [-mag2 * ux, -mag2 * uy, -mag2 * uz];
  return [a1, a2];
}

export function relativeAcceleration(m1: number, m2: number, r: Vec2, G = G_SI): Vec2 {
  const norm = hypot2(r[0], r[1]);
  if (!Number.isFinite(norm) || norm <= 0) throw new Error('Relative separation is zero; acceleration is undefined.');
  const ux = r[0] / norm;
  const uy = r[1] / norm;
  const M = m1 + m2;
  const mag = -(Number.isFinite(M) ? accelMagOverDistSq(G, M, norm) : accelMagOverDistSq(G, m1, norm) + accelMagOverDistSq(G, m2, norm));
  return [mag * ux, mag * uy];
}

export function kineticEnergy(m1: number, v1: Vec2, m2: number, v2: Vec2): number {
  return 0.5 * m1 * dot2(v1, v1) + 0.5 * m2 * dot2(v2, v2);
}

export function potentialEnergy(m1: number, m2: number, r1: Vec2, r2: Vec2, G = G_SI): number {
  const r = separation(r1, r2);
  if (r <= 0) return -Infinity;
  const direct = (-G * m1 * m2) / r;
  if (Number.isFinite(direct)) return direct;
  return -G * (m1 / r) * m2;
}

export function mechanicalEnergy(
  m1: number,
  m2: number,
  r1: Vec2,
  v1: Vec2,
  r2: Vec2,
  v2: Vec2,
  G = G_SI,
): number {
  return kineticEnergy(m1, v1, m2, v2) + potentialEnergy(m1, m2, r1, r2, G);
}

export function mechanicalEnergy3D(
  m1: number,
  m2: number,
  r1: Vec3,
  v1: Vec3,
  r2: Vec3,
  v2: Vec3,
  G = G_SI,
): number {
  const r = Math.hypot(r1[0] - r2[0], r1[1] - r2[1], r1[2] - r2[2]);
  const kinetic = 0.5 * m1 * dot3(v1, v1) + 0.5 * m2 * dot3(v2, v2);
  let potential = -Infinity;
  if (r > 0) {
    const direct = (-G * m1 * m2) / r;
    potential = Number.isFinite(direct) ? direct : -G * (m1 / r) * m2;
  }
  return kinetic + potential;
}

export function specificEnergy(m1: number, m2: number, r: Vec2, v: Vec2, G = G_SI): number {
  const norm = hypot2(r[0], r[1]);
  if (!Number.isFinite(norm) || norm <= 0) throw new Error('Relative separation must be positive.');
  const M = m1 + m2;
  const pot = Number.isFinite(M) ? (G * M) / norm : G * (m1 / norm + m2 / norm);
  return 0.5 * dot2(v, v) - pot;
}

export function angularMomentum(
  m1: number,
  r1: Vec2,
  v1: Vec2,
  m2: number,
  r2: Vec2,
  v2: Vec2,
): number {
  return m1 * (r1[0] * v1[1] - r1[1] * v1[0]) + m2 * (r2[0] * v2[1] - r2[1] * v2[0]);
}

export function angularMomentum3D(
  m1: number,
  r1: Vec3,
  v1: Vec3,
  m2: number,
  r2: Vec3,
  v2: Vec3,
): Vec3 {
  const l1 = cross3(r1, [m1 * v1[0], m1 * v1[1], m1 * v1[2]]);
  const l2 = cross3(r2, [m2 * v2[0], m2 * v2[1], m2 * v2[2]]);
  return [l1[0] + l2[0], l1[1] + l2[1], l1[2] + l2[2]];
}

export function linearMomentum3D(m1: number, v1: Vec3, m2: number, v2: Vec3): Vec3 {
  return [m1 * v1[0] + m2 * v2[0], m1 * v1[1] + m2 * v2[1], m1 * v1[2] + m2 * v2[2]];
}

export function relativeAngularMomentum(mu: number, r: Vec2, v: Vec2): number {
  return mu * (r[0] * v[1] - r[1] * v[0]);
}

export function specificAngularMomentum(r: Vec2, v: Vec2): number {
  return r[0] * v[1] - r[1] * v[0];
}
