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

// Bounded client-side LRU cache for deterministic API responses so tab/preset switching is instant
const CLIENT_CACHE_LIMIT = 40;
const clientCache = new Map<string, unknown>();

function cacheGet<T>(key: string): T | undefined {
  if (!clientCache.has(key)) return undefined;
  const val = clientCache.get(key) as T;
  clientCache.delete(key);
  clientCache.set(key, val);
  return val;
}

function cacheSet(key: string, value: unknown): void {
  if (clientCache.size >= CLIENT_CACHE_LIMIT) {
    const oldest = clientCache.keys().next().value;
    if (oldest !== undefined) clientCache.delete(oldest);
  }
  clientCache.set(key, value);
}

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

async function cachedRequest<T>(
  cacheKey: string,
  path: string,
  init?: RequestInit,
  timeoutMs = 30000,
): Promise<T> {
  if (init?.signal?.aborted) {
    throw new DOMException('Request aborted', 'AbortError');
  }
  const hit = cacheGet<T>(cacheKey);
  if (hit !== undefined) return hit;
  const data = await request<T>(path, init, timeoutMs);
  cacheSet(cacheKey, data);
  return data;
}

export function fetchHealth(signal?: AbortSignal): Promise<Health> {
  return request<Health>('/api/health', { signal }, 5000);
}

export function fetchConstants(signal?: AbortSignal): Promise<Constants> {
  return cachedRequest<Constants>('get:/api/constants', '/api/constants', { signal });
}

export async function fetchPresets(signal?: AbortSignal): Promise<Preset[]> {
  const res = await cachedRequest<{ presets: Preset[] }>('get:/api/presets', '/api/presets', { signal });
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
  const body = { presetId, ...options };
  return cachedRequest<SimulationResult>(
    `preset:${presetId}:${options.solver ?? ''}:${options.timeScale ?? ''}:${options.stepScale ?? ''}`,
    '/api/simulation/preset',
    {
      method: 'POST',
      body: JSON.stringify(body),
      signal,
    },
  );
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
  const body = { presetId, ...options };
  return cachedRequest<CompareResult>(
    `compare:${presetId}:${options.solver ?? ''}:${options.timeScale ?? ''}:${options.stepScale ?? ''}`,
    '/api/simulation/compare',
    {
      method: 'POST',
      body: JSON.stringify(body),
      signal,
    },
  );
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
  const res = await cachedRequest<{ experiments: ExperimentSummary[] }>(
    'get:/api/experiments',
    '/api/experiments',
    { signal },
  );
  return res.experiments;
}

export function runExperiment(
  experimentId: string,
  parameters: Record<string, number> = {},
  signal?: AbortSignal,
): Promise<ExperimentResult> {
  const paramKey = JSON.stringify(parameters);
  return cachedRequest<ExperimentResult>(
    `exp:${experimentId}:${paramKey}`,
    `/api/experiments/${encodeURIComponent(experimentId)}/run`,
    {
      method: 'POST',
      body: JSON.stringify({ parameters }),
      signal,
    },
  );
}

export function runScientificAudit(signal?: AbortSignal, forceRefresh = false): Promise<AuditReport> {
  if (forceRefresh) {
    clientCache.delete('get:/api/audit/run');
  }
  const url = forceRefresh ? '/api/audit/run?refresh=1' : '/api/audit/run';
  return cachedRequest<AuditReport>('get:/api/audit/run', url, { signal }, 60000);
}
