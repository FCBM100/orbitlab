/** Shared TypeScript contracts for the ORBITLAB frontend. */

export type Vec2 = [number, number]

export type SolverId = 'euler' | 'verlet' | 'rk4' | 'dop853'

export type MassUnit = 'kg' | 'g' | 'earth' | 'solar'

export interface Health {
  status: string
  service: string
  version: string
  engine: string
  python: string
  numpy: string
  scipy: string
  timestamp: string
}

export interface Constants {
  units: string
  G: number
  G_unit: string
  massUnits: string[]
  referenceMasses: Record<string, number>
  solvers: string[]
  dimensions: number
}

export interface Preset {
  id: string
  name: string
  description: string
  m1: number
  m2: number
  r1: Vec2
  r2: Vec2
  v1: Vec2
  v2: Vec2
  totalTime: number
  dt: number
  solver: SolverId
  G: number
  tags: string[]
}

export interface SimulationRequestPayload {
  m1: number
  m2: number
  r1: Vec2
  r2: Vec2
  v1: Vec2
  v2: Vec2
  totalTime: number
  dt: number
  solver: SolverId
  G: number
  rtol?: number
  atol?: number
  collisionRadius?: number
  sampleLimit?: number
}

export interface OrbitElements {
  classification: string
  eccentricity?: number | null
  semi_major_axis?: number | null
  specific_energy?: number | null
}

export interface SimulationResult {
  model: string
  config: SimulationRequestPayload
  solver: SolverId
  solverLabel: string
  steps: number
  runtimeMs: number
  terminated: boolean
  sampled: boolean
  reducedMass: number
  totalMass: number
  energyDrift: number | null
  angularMomentumDrift: number | null
  elementsInitial: OrbitElements
  elementsFinal: OrbitElements
  series: {
    time: number[]
    r1: Vec2[]
    v1: Vec2[]
    r2: Vec2[]
    v2: Vec2[]
    com: Vec2[]
    relative: Vec2[]
    separation: number[]
    relativeSpeed: number[]
    force: number[]
    energy: number[]
    angularMomentum: number[]
  }
}

export interface CompareResult {
  config: SimulationRequestPayload
  statistics: {
    maxPositionDifference: number
    meanPositionDifference: number
    finalPositionDifference: number
    maxVelocityDifference: number
    meanVelocityDifference: number
    finalVelocityDifference: number
    relativePositionDifference: number
    samples: number
  }
  runtimeMs: number
  reducedMass: number
  totalMass: number
  elements: OrbitElements
  series: {
    time: number[]
    originalRelative: Vec2[]
    reducedRelative: Vec2[]
    positionDifference: number[]
    velocityDifference: number[]
  }
  twoBody: SimulationResult
  reducedMassModel: SimulationResult
}

export interface CalculatorResult {
  si: {
    m1: number
    m2: number
    totalMass: number
    mu: number
  }
  results: {
    reducedToTotalRatio: number
    reducedToLighterRatio: number
  }
  steps: Array<{ title: string; expression: string; note: string }>
}

export interface ExperimentSeries {
  x: number[]
  y: number[]
  label: string
  xLabel: string
  yLabel: string
  xLog?: boolean
  yLog?: boolean
}

export interface ExperimentResult {
  id: string
  number: number
  title: string
  objective: string
  question: string
  hypothesis: string
  independentVariable: string
  controlledVariables: string[]
  procedure: string
  measuredQuantities: string[]
  expectedBehaviour: string
  interpretation: string
  parameters: Record<string, number>
  table: { columns: string[]; rows: Record<string, unknown>[] }
  series: ExperimentSeries[]
  metrics: Record<string, number | string>
  durationMs: number
}

export interface ExperimentSummary {
  id: string
  number: number
  title: string
}

export interface Fetched<T> {
  data: T
  offline: boolean
}
