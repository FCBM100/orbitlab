import { G_SI, M_EARTH, M_MOON, M_SUN, MASS_UNITS } from '../../../server/constants.ts';
import { runFullAudit } from '../../../server/audit.ts';
import { ExperimentError, listExperiments, runExperiment } from '../../../server/experiments.ts';
import { SOLVER_LABELS, SUPPORTED_SOLVERS, SolverError } from '../../../server/integrators.ts';
import { getPreset, listPresets, type SolverId } from '../../../server/presets.ts';
import {
  SimulationError,
  compareModels,
  configFromPreset,
  roundList2D,
  sampleIndices,
  serializeReducedMass,
  serializeTwoBody,
  simulateReducedMass,
  simulateTwoBody,
  validateConfig,
} from '../../../server/simulation.ts';
import { reducedMass, reducedMassRatio, totalMass } from '../../../server/twobody.ts';
import type {
  AuditReport,
  CalculatorResult,
  CompareResult,
  Constants,
  ExperimentResult,
  ExperimentSummary,
  Health,
  MassUnit,
  Preset,
  SimulationRequestPayload,
  SimulationResult,
} from '../types';

export class LocalEngineError extends Error {
  status: number;
  constructor(message: string, status = 422) {
    super(message);
    this.name = 'LocalEngineError';
    this.status = status;
  }
}

function rethrowEngineError(err: unknown): never {
  if (err instanceof LocalEngineError) throw err;
  if (err instanceof SimulationError || err instanceof SolverError || err instanceof ExperimentError) {
    throw new LocalEngineError(err.message, 422);
  }
  if (err instanceof Error && err.message.startsWith('Unknown preset')) {
    throw new LocalEngineError(err.message, 404);
  }
  throw new LocalEngineError(err instanceof Error ? err.message : 'Unexpected physics engine error.', 400);
}

function buildConfigFromPayload(payload: SimulationRequestPayload) {
  return validateConfig({
    m1: payload.m1,
    m2: payload.m2,
    r1: payload.r1,
    r2: payload.r2,
    v1: payload.v1,
    v2: payload.v2,
    totalTime: payload.totalTime,
    dt: payload.dt,
    solver: payload.solver ?? 'rk4',
    G: payload.G ?? G_SI,
    rtol: payload.rtol ?? 1e-10,
    atol: payload.atol ?? 1e-12,
    collisionRadius: payload.collisionRadius ?? 0,
    body1Radius: payload.body1Radius ?? 0,
    body2Radius: payload.body2Radius ?? 0,
    sampleLimit: payload.sampleLimit ?? 900,
  });
}

function buildConfigFromPreset(
  presetId: string,
  options: { solver?: SolverId; timeScale?: number; stepScale?: number } = {},
) {
  const preset = getPreset(presetId);
  const overrides: Partial<{ solver: SolverId; totalTime: number; dt: number }> = {};
  if (options.solver !== undefined) {
    overrides.solver = options.solver;
  }
  if (options.timeScale !== undefined) {
    if (!Number.isFinite(options.timeScale) || options.timeScale <= 0 || options.timeScale > 50) {
      throw new SimulationError('timeScale must be between 0 and 50.');
    }
    overrides.totalTime = preset.totalTime * options.timeScale;
  }
  if (options.stepScale !== undefined) {
    if (!Number.isFinite(options.stepScale) || options.stepScale <= 0 || options.stepScale > 100) {
      throw new SimulationError('stepScale must be between 0 and 100.');
    }
    overrides.dt = preset.dt * options.stepScale;
  }
  return configFromPreset(preset, overrides);
}

export function localHealth(): Health {
  return {
    status: 'ok',
    service: 'ORBITLAB Physics Engine (Embedded)',
    version: '1.0.0',
    engine: 'In-Browser TypeScript Physics Engine',
    timestamp: new Date().toISOString(),
  };
}

export function localConstants(): Constants {
  return {
    units: 'SI (metre, kilogram, second)',
    G: G_SI,
    G_unit: 'm^3 kg^-1 s^-2',
    massUnits: MASS_UNITS,
    referenceMasses: { earth: M_EARTH, moon: M_MOON, sun: M_SUN },
    solvers: SUPPORTED_SOLVERS.map((id) => ({ id, label: SOLVER_LABELS[id] })),
    dimensions: 2,
  };
}

export function localPresets(): Preset[] {
  return listPresets() as Preset[];
}

export function localCalculateReducedMass(payload: {
  m1: number;
  m2: number;
  unit: MassUnit;
}): CalculatorResult {
  try {
    const { m1: m1Input, m2: m2Input, unit = 'kg' } = payload;
    const factor = Object.prototype.hasOwnProperty.call(MASS_UNITS, unit) ? MASS_UNITS[unit] : undefined;
    if (!factor) {
      throw new LocalEngineError(`Unsupported mass unit '${unit}'.`, 422);
    }
    if (!Number.isFinite(m1Input) || !Number.isFinite(m2Input) || m1Input <= 0 || m2Input <= 0) {
      throw new LocalEngineError('Masses must be finite, strictly positive numbers.', 422);
    }
    const m1 = m1Input * factor;
    const m2 = m2Input * factor;
    if (!Number.isFinite(m1) || !Number.isFinite(m2)) {
      throw new LocalEngineError('Converted SI mass values exceed finite IEEE-754 limits.', 422);
    }
    const M = totalMass(m1, m2);
    if (!Number.isFinite(M) || M <= 0) {
      throw new LocalEngineError('Total mass exceeds finite IEEE-754 limits.', 422);
    }
    const mu = reducedMass(m1, m2);
    if (!Number.isFinite(mu) || mu <= 0) {
      throw new LocalEngineError('Calculated reduced mass exceeds finite IEEE-754 limits.', 422);
    }
    const ratio = reducedMassRatio(m1, m2);
    const fmt = (x: number) => Number(x.toPrecision(6)).toString();
    return {
      input: { m1: m1Input, m2: m2Input, unit },
      si: { m1, m2, mu, totalMass: M },
      results: {
        body1Mass: m1,
        body2Mass: m2,
        totalMass: M,
        reducedMass: mu,
        reducedToTotalRatio: ratio,
        reducedToLighterRatio: mu / Math.min(m1, m2),
      },
      steps: [
        {
          title: 'Step 1 — Identify the input masses',
          expression: `m1 = ${fmt(m1)} kg,  m2 = ${fmt(m2)} kg`,
          note:
            unit !== 'kg'
              ? `Both values were converted from ${unit} to kilograms.`
              : 'Both values are already in kilograms.',
        },
        {
          title: 'Step 2 — Apply the reduced-mass formula',
          expression: 'mu = m1 m2 / (m1 + m2)',
          note: 'This is the mass of the equivalent one-body problem in relative coordinates.',
        },
        {
          title: 'Step 3 — Substitute the numerical values',
          expression: `mu = (${fmt(m1)} x ${fmt(m2)}) / (${fmt(m1)} + ${fmt(m2)})`,
          note: `The total mass M = m1 + m2 = ${fmt(M)} kg.`,
        },
        {
          title: 'Step 4 — Calculate the result',
          expression: `mu = ${fmt(m1 * m2)} / ${fmt(M)} = ${fmt(mu)} kg`,
          note: `mu / M = ${fmt(ratio)} (the maximum value 0.25 occurs for equal masses).`,
        },
        {
          title: 'Step 5 — State the result with its unit',
          expression: `mu = ${fmt(mu)} kg`,
          note: 'The reduced mass is always smaller than or equal to the lighter body.',
        },
      ],
    };
  } catch (err) {
    rethrowEngineError(err);
  }
}

export function localSimulatePreset(
  presetId: string,
  options: { solver?: SolverId; timeScale?: number; stepScale?: number } = {},
): SimulationResult {
  try {
    const cfg = buildConfigFromPreset(presetId, options);
    const start = performance.now();
    const simBody = simulateTwoBody(cfg);
    const reduced = simulateReducedMass(cfg);
    const runtimeMs = performance.now() - start;
    const out = serializeTwoBody(simBody);
    const reducedIdx = sampleIndices(reduced.time.length, cfg.sampleLimit);
    const rSer = serializeReducedMass(reduced);
    return {
      ...(out as unknown as SimulationResult),
      reducedModel: {
        relative: roundList2D(reducedIdx.map((i) => reduced.r[i])),
        relativeVelocity: roundList2D(reducedIdx.map((i) => reduced.v[i])),
        energyDrift: rSer.energyDrift,
        angularMomentumDrift: rSer.angularMomentumDrift,
      },
      runtimeMs,
      presetId,
    };
  } catch (err) {
    rethrowEngineError(err);
  }
}

export function localSimulateTwoBody(
  payload: SimulationRequestPayload,
  options: { includeReduced?: boolean } = {},
): SimulationResult {
  try {
    const cfg = buildConfigFromPayload(payload);
    const start = performance.now();
    const result = simulateTwoBody(cfg);
    const out = serializeTwoBody(result) as unknown as SimulationResult;
    if (options.includeReduced) {
      try {
        const reduced = simulateReducedMass(cfg);
        const reducedIdx = sampleIndices(reduced.time.length, cfg.sampleLimit);
        const rSer = serializeReducedMass(reduced);
        const runtimeMs = performance.now() - start;
        return {
          ...out,
          reducedModel: {
            relative: roundList2D(reducedIdx.map((i) => reduced.r[i])),
            relativeVelocity: roundList2D(reducedIdx.map((i) => reduced.v[i])),
            energyDrift: rSer.energyDrift,
            angularMomentumDrift: rSer.angularMomentumDrift,
          },
          runtimeMs,
        };
      } catch {
        // Keep primary two-body result if reduced-mass overlay fails independently
      }
    }
    return out;
  } catch (err) {
    rethrowEngineError(err);
  }
}

export function localSimulateReducedMass(payload: SimulationRequestPayload): SimulationResult {
  try {
    const cfg = buildConfigFromPayload(payload);
    const result = simulateReducedMass(cfg);
    return serializeReducedMass(result) as unknown as SimulationResult;
  } catch (err) {
    rethrowEngineError(err);
  }
}

export function localComparePreset(
  presetId: string,
  options: { solver?: SolverId; timeScale?: number; stepScale?: number } = {},
): CompareResult {
  try {
    const cfg = buildConfigFromPreset(presetId, options);
    return compareModels(cfg) as unknown as CompareResult;
  } catch (err) {
    rethrowEngineError(err);
  }
}

export function localCompareCustom(payload: SimulationRequestPayload): CompareResult {
  try {
    const cfg = buildConfigFromPayload(payload);
    return compareModels(cfg) as unknown as CompareResult;
  } catch (err) {
    rethrowEngineError(err);
  }
}

export function localExperimentIndex(): ExperimentSummary[] {
  return listExperiments() as ExperimentSummary[];
}

export function localRunExperiment(
  experimentId: string,
  parameters: Record<string, number> = {},
): ExperimentResult {
  try {
    return runExperiment(experimentId, parameters) as unknown as ExperimentResult;
  } catch (err) {
    rethrowEngineError(err);
  }
}

export function localRunAudit(): AuditReport {
  try {
    return runFullAudit() as unknown as AuditReport;
  } catch (err) {
    rethrowEngineError(err);
  }
}
