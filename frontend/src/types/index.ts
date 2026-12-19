export type Vec2 = [number, number];

export type SolverId = 'euler' | 'symplectic-euler' | 'verlet' | 'leapfrog' | 'rk4' | 'dop853';

export type MassUnit = 'kg' | 'g' | 'earth' | 'solar';

export interface Health {
  status: string;
  service: string;
  version: string;
  engine: string;
  timestamp: string;
}

export interface SolverOption {
  id: SolverId;
  label: string;
}

export interface Constants {
  units: string;
  G: number;
  G_unit: string;
  massUnits: Record<string, number>;
  referenceMasses: { earth: number; moon: number; sun: number };
  solvers: SolverOption[];
  dimensions: number;
}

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

export interface SimulationRequestPayload {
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
  rtol?: number;
  atol?: number;
  collisionRadius?: number;
  body1Radius?: number;
  body2Radius?: number;
  sampleLimit?: number;
}

export interface CollisionInfo {
  occurred: boolean;
  radius: number;
  impactTime: number | null;
  impactSeparation: number | null;
  minSeparation: number;
  reason: 'collision_radius_reached' | 'none' | string;
}

export interface OrbitElements {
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

export interface SimulationSeries {
  time: number[];
  r1: Vec2[];
  v1: Vec2[];
  r2: Vec2[];
  v2: Vec2[];
  com: Vec2[];
  relative: Vec2[];
  separation: number[];
  relativeSpeed: number[];
  force: number[];
  kineticEnergy?: number[];
  potentialEnergy?: number[];
  energy: number[];
  angularMomentum: number[];
  linearMomentum?: Vec2[];
  linearMomentumMagnitude?: number[];
}

export interface ReducedModelOverlay {
  relative: Vec2[];
  relativeVelocity: Vec2[];
  energyDrift: number | null;
  angularMomentumDrift: number | null;
}

export interface SimulationResult {
  model: string;
  config: SimulationRequestPayload;
  solver: SolverId;
  solverLabel: string;
  steps: number;
  runtimeMs: number;
  terminated: boolean;
  collision?: CollisionInfo;
  sampled: number;
  reducedMass: number;
  totalMass: number;
  energyDrift: number | null;
  angularMomentumDrift: number | null;
  linearMomentumDrift?: number | null;
  comDrift?: number | null;
  elementsInitial: OrbitElements;
  elementsFinal: OrbitElements;
  series: SimulationSeries;
  reducedModel?: ReducedModelOverlay;
  presetId?: string;
}

export interface CompareResult {
  config: SimulationRequestPayload;
  statistics: {
    maxPositionDifference: number;
    meanPositionDifference: number;
    finalPositionDifference: number;
    maxVelocityDifference: number;
    meanVelocityDifference: number;
    finalVelocityDifference: number;
    relativePositionDifference: number;
    samples: number;
  };
  runtimeMs: number;
  reducedMass: number;
  totalMass: number;
  elements: OrbitElements;
  series: {
    time: number[];
    originalRelative: Vec2[];
    reducedRelative: Vec2[];
    positionDifference: number[];
    velocityDifference: number[];
  };
  twoBody: { energyDrift: number | null; angularMomentumDrift: number | null };
  reducedMassModel: { energyDrift: number | null; angularMomentumDrift: number | null };
}

export interface CalculatorResult {
  input: { m1: number; m2: number; unit: MassUnit };
  si: { m1: number; m2: number; mu: number; totalMass: number };
  results: {
    body1Mass: number;
    body2Mass: number;
    totalMass: number;
    reducedMass: number;
    reducedToTotalRatio: number;
    reducedToLighterRatio: number;
  };
  steps: Array<{ title: string; expression: string; note: string }>;
}

export interface ExperimentSeries {
  x: number[];
  y: number[];
  label: string;
  xLabel: string;
  yLabel: string;
  xLog?: boolean;
  yLog?: boolean;
}

export interface ExperimentResult {
  id: string;
  number: number;
  title: string;
  objective: string;
  question: string;
  hypothesis: string;
  independentVariable: string;
  controlledVariables: string[];
  procedure: string;
  measuredQuantities: string[];
  expectedBehaviour: string;
  interpretation: string;
  parameters: Record<string, unknown>;
  table: { columns: string[]; rows: Record<string, unknown>[] };
  series: ExperimentSeries[];
  metrics: Record<string, unknown>;
  durationMs: number;
}

export interface ExperimentSummary {
  id: string;
  number: number;
  title: string;
}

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
