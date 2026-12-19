import { AU, G_SI, M_EARTH, M_MOON, M_SUN } from './constants.ts';
import { circularVelocity } from './orbital.ts';
import type { Vec2 } from './twobody.ts';

export type SolverId = 'euler' | 'symplectic-euler' | 'verlet' | 'leapfrog' | 'rk4' | 'dop853';

export interface Preset {
  id: string;
  name: string;
  description: string;
  m1: number;
  m2: number;
  r1: Vec2;
  r2: Vec2;
  v1: Vec2;
  v2: Vec2;
  totalTime: number;
  dt: number;
  solver: SolverId;
  G: number;
  tags: string[];
}

function circularPair(m1: number, m2: number, radius: number, G = G_SI): [Vec2, Vec2] {
  const M = m1 + m2;
  const vRel = circularVelocity(m1, m2, radius, G);
  return [
    [0.0, (vRel * m2) / M],
    [0.0, (-vRel * m1) / M],
  ];
}

function solarVariant(
  id: string,
  name: string,
  description: string,
  speedFactor: number,
  timeFactor: number,
  tags: string[],
): Preset {
  const radius = 1.0 * AU;
  const m1 = M_SUN;
  const m2 = M_EARTH;
  const [v1b, v2b] = circularPair(m1, m2, radius);
  const period = (2.0 * Math.PI * radius ** 1.5) / Math.sqrt(G_SI * (m1 + m2));
  return {
    id,
    name,
    description,
    m1,
    m2,
    r1: [(-radius * m2) / (m1 + m2), 0.0],
    r2: [(radius * m1) / (m1 + m2), 0.0],
    v1: [v1b[0] * speedFactor, v1b[1] * speedFactor],
    v2: [v2b[0] * speedFactor, v2b[1] * speedFactor],
    totalTime: period * timeFactor,
    dt: period / 1200.0,
    solver: 'rk4',
    G: G_SI,
    tags,
  };
}

function makeEqualMass(): Preset {
  const m = 1.0e30;
  const radius = 2.0 * AU;
  const [v1, v2] = circularPair(m, m, radius);
  const period = (2.0 * Math.PI * radius ** 1.5) / Math.sqrt(G_SI * 2.0 * m);
  return {
    id: 'equal-mass',
    name: 'Equal Mass System',
    description:
      'Two equal 1.0×10³⁰ kg (~0.50 solar-mass) stars separated by 2 AU. Both bodies orbit the barycentre with equal speed, and the reduced mass equals one quarter of the total mass (μ = M/4 = m/2).',
    m1: m,
    m2: m,
    r1: [-radius / 2.0, 0.0],
    r2: [radius / 2.0, 0.0],
    v1,
    v2,
    totalTime: period,
    dt: period / 1200.0,
    solver: 'rk4',
    G: G_SI,
    tags: ['mass-ratio', 'binary'],
  };
}

function makeUnequalMass(): Preset {
  const m1 = 4.0e30;
  const m2 = 2.0e29;
  const radius = 3.0 * AU;
  const [v1, v2] = circularPair(m1, m2, radius);
  const period = (2.0 * Math.PI * radius ** 1.5) / Math.sqrt(G_SI * (m1 + m2));
  return {
    id: 'unequal-mass',
    name: 'Unequal Mass System',
    description:
      'A 4.0×10³⁰ kg (~2.01 solar-mass) primary and a 2.0×10²⁹ kg (~0.10 solar-mass) companion separated by 3 AU. The reduced mass is close to, but below, the secondary mass.',
    m1,
    m2,
    r1: [(-radius * m2) / (m1 + m2), 0.0],
    r2: [(radius * m1) / (m1 + m2), 0.0],
    v1,
    v2,
    totalTime: period,
    dt: period / 1200.0,
    solver: 'rk4',
    G: G_SI,
    tags: ['mass-ratio', 'binary'],
  };
}

function makeExtremeRatio(): Preset {
  const m1 = M_SUN;
  const m2 = M_EARTH / 300.0;
  const radius = 0.05 * AU;
  const [v1, v2] = circularPair(m1, m2, radius);
  const period = (2.0 * Math.PI * radius ** 1.5) / Math.sqrt(G_SI * (m1 + m2));
  return {
    id: 'extreme-ratio',
    name: 'Extreme Mass Ratio',
    description:
      'A solar-mass star with a 1.99×10²² kg (~0.27 Moon-mass) companion at 0.05 AU. The reduced mass is within one part in 10^8 of the secondary mass.',
    m1,
    m2,
    r1: [(-radius * m2) / (m1 + m2), 0.0],
    r2: [(radius * m1) / (m1 + m2), 0.0],
    v1,
    v2,
    totalTime: period * 2.0,
    dt: period / 2000.0,
    solver: 'rk4',
    G: G_SI,
    tags: ['mass-ratio', 'extreme'],
  };
}

function makeEarthMoon(): Preset {
  const m1 = M_EARTH;
  const m2 = M_MOON;
  const radius = 3.844e8;
  const [v1, v2] = circularPair(m1, m2, radius);
  const period = (2.0 * Math.PI * radius ** 1.5) / Math.sqrt(G_SI * (m1 + m2));
  return {
    id: 'earth-moon',
    name: 'Earth–Moon System',
    description:
      'The real Earth–Moon pair at its mean separation of 384 400 km. This is the reference case used in the report.',
    m1,
    m2,
    r1: [(-radius * m2) / (m1 + m2), 0.0],
    r2: [(radius * m1) / (m1 + m2), 0.0],
    v1,
    v2,
    totalTime: period,
    dt: period / 1200.0,
    solver: 'rk4',
    G: G_SI,
    tags: ['real-system', 'baseline'],
  };
}

const PRESET_LIST: Preset[] = [
  solarVariant(
    'circular',
    'Circular Orbit',
    'Earth-mass planet on a circular orbit at 1 AU around a solar-mass star. The relative speed equals the local circular speed, so the separation is constant.',
    1.0,
    1.0,
    ['orbit', 'circular', 'baseline'],
  ),
  solarVariant(
    'elliptical',
    'Elliptical Orbit',
    'Same 1 AU system launched at 82 % of the circular speed. The relative speed is below the escape speed, so the orbit is bound and eccentric.',
    0.82,
    1.0,
    ['orbit', 'elliptical', 'baseline'],
  ),
  solarVariant(
    'parabolic',
    'Parabolic Trajectory',
    'The relative speed is exactly the escape speed, so the specific orbital energy is zero and the trajectory is parabolic.',
    Math.SQRT2,
    2.0,
    ['orbit', 'parabolic', 'critical'],
  ),
  solarVariant(
    'hyperbolic',
    'Hyperbolic Trajectory',
    'The relative speed exceeds the escape speed, giving positive specific energy and a hyperbolic fly-by.',
    1.5,
    0.6,
    ['orbit', 'hyperbolic', 'flyby'],
  ),
  makeEqualMass(),
  makeUnequalMass(),
  makeExtremeRatio(),
  makeEarthMoon(),
];

export const PRESETS: Record<string, Preset> = Object.fromEntries(PRESET_LIST.map((p) => [p.id, p]));

export function listPresets(): Preset[] {
  return PRESET_LIST;
}

export function getPreset(presetId: string): Preset {
  const preset = PRESETS[presetId];
  if (!preset) {
    const available = Object.keys(PRESETS).join(', ');
    throw new Error(`Unknown preset '${presetId}'. Available presets: ${available}.`);
  }
  return preset;
}
