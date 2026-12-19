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
  SolverId,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');

export class ApiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function isAbortError(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError');
}

async function request<T>(
  path: string,
  init?: RequestInit,
  timeoutMs = 30000,
): Promise<T> {
  const controller = new AbortController();
  const externalSignal = init?.signal ?? undefined;
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      throw new DOMException('Request aborted', 'AbortError');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      ...init?.headers,
    };
    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers,
      signal: controller.signal,
    });
    const text = await res.text();
    let payload: unknown = null;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = null;
      }
    }
    if (!res.ok) {
      const detail =
        payload && typeof payload === 'object' && 'detail' in payload
          ? String((payload as { detail: unknown }).detail)
          : `Request failed with HTTP status ${res.status}.`;
      throw new ApiError(detail, res.status);
    }
    return payload as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (isAbortError(err)) {
      if (externalSignal?.aborted && !timedOut) {
        throw new DOMException('Request aborted', 'AbortError');
      }
      throw new ApiError('The physics engine request timed out. Please try again.');
    }
    throw new ApiError('Could not reach the physics engine API. Verify that the server is running.');
  } finally {
    window.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export function fetchHealth(signal?: AbortSignal): Promise<Health> {
  return request<Health>('/api/health', { signal }, 5000);
}

export function fetchConstants(signal?: AbortSignal): Promise<Constants> {
  return request<Constants>('/api/constants', { signal });
}

export async function fetchPresets(signal?: AbortSignal): Promise<Preset[]> {
  const res = await request<{ presets: Preset[] }>('/api/presets', { signal });
  return res.presets;
}

export function calculateReducedMass(
  payload: {
    m1: number;
    m2: number;
    unit: MassUnit;
  },
  signal?: AbortSignal,
): Promise<CalculatorResult> {
  return request<CalculatorResult>('/api/calculator/reduced-mass', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export function runPresetSimulation(
  presetId: string,
  options: { solver?: SolverId; timeScale?: number; stepScale?: number } = {},
  signal?: AbortSignal,
): Promise<SimulationResult> {
  return request<SimulationResult>('/api/simulation/preset', {
    method: 'POST',
    body: JSON.stringify({ presetId, ...options }),
    signal,
  });
}

export function runTwoBodySimulation(
  payload: SimulationRequestPayload,
  options: { includeReduced?: boolean } = {},
  signal?: AbortSignal,
): Promise<SimulationResult> {
  return request<SimulationResult>('/api/simulation/two-body', {
    method: 'POST',
    body: JSON.stringify({ ...payload, ...options }),
    signal,
  });
}

export function runReducedMassSimulation(
  payload: SimulationRequestPayload,
  signal?: AbortSignal,
): Promise<SimulationResult> {
  return request<SimulationResult>('/api/simulation/reduced-mass', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export function runPresetComparison(
  presetId: string,
  options: { solver?: SolverId; timeScale?: number; stepScale?: number } = {},
  signal?: AbortSignal,
): Promise<CompareResult> {
  return request<CompareResult>('/api/simulation/compare', {
    method: 'POST',
    body: JSON.stringify({ presetId, ...options }),
    signal,
  });
}

export function runCustomComparison(
  payload: SimulationRequestPayload,
  signal?: AbortSignal,
): Promise<CompareResult> {
  return request<CompareResult>('/api/simulation/compare', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export async function fetchExperimentIndex(signal?: AbortSignal): Promise<ExperimentSummary[]> {
  const res = await request<{ experiments: ExperimentSummary[] }>('/api/experiments', { signal });
  return res.experiments;
}

export function runExperiment(
  experimentId: string,
  parameters: Record<string, number> = {},
  signal?: AbortSignal,
): Promise<ExperimentResult> {
  return request<ExperimentResult>(`/api/experiments/${encodeURIComponent(experimentId)}/run`, {
    method: 'POST',
    body: JSON.stringify({ parameters }),
    signal,
  });
}

export function runScientificAudit(signal?: AbortSignal): Promise<AuditReport> {
  return request<AuditReport>('/api/audit/run', { signal }, 60000);
}
