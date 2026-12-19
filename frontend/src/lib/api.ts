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

const API_BASE = String(
  (import.meta as { env?: { VITE_API_URL?: string } }).env?.VITE_API_URL ?? '',
).replace(/\/+$/, '');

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

export type EngineSource = 'checking' | 'remote' | 'local';

let engineSource: EngineSource = 'checking';
let remoteFailedAt = 0;
const REMOTE_RETRY_COOLDOWN_MS = 30_000;
const sourceListeners = new Set<(src: EngineSource) => void>();

function setEngineSource(next: EngineSource): void {
  if (next === 'remote') remoteFailedAt = 0;
  if (next === 'local') remoteFailedAt = Date.now();
  if (engineSource === next) return;
  engineSource = next;
  for (const listener of sourceListeners) {
    listener(next);
  }
}

export function getEngineSource(): EngineSource {
  return engineSource;
}

export function subscribeEngineSource(listener: (src: EngineSource) => void): () => void {
  sourceListeners.add(listener);
  return () => {
    sourceListeners.delete(listener);
  };
}

function shouldSkipRemoteTemporarily(): boolean {
  return engineSource === 'local' && Date.now() - remoteFailedAt < REMOTE_RETRY_COOLDOWN_MS;
}

class BackendUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackendUnavailableError';
  }
}

function isStaticOrProxyUnavailableStatus(status: number): boolean {
  return status === 404 || status === 405 || status === 501 || status === 502 || status === 503 || status === 504;
}

async function fetchRemote<T>(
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

  const timer = globalThis.setTimeout(() => {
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
    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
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
      if (isStaticOrProxyUnavailableStatus(res.status)) {
        throw new BackendUnavailableError(`Backend returned HTTP ${res.status}`);
      }
      if (res.status >= 500 && (!payload || typeof payload !== 'object')) {
        throw new BackendUnavailableError(`Backend proxy error HTTP ${res.status}`);
      }
      const detail =
        payload && typeof payload === 'object' && 'detail' in payload
          ? String((payload as { detail: unknown }).detail)
          : `Request failed with HTTP status ${res.status}.`;
      throw new ApiError(detail, res.status);
    }

    // Detect static host / Vite SPA fallback returning index.html for /api/*
    if (
      payload === null ||
      typeof payload !== 'object' ||
      (contentType.includes('text/html') && !contentType.includes('application/json'))
    ) {
      throw new BackendUnavailableError('Received non-JSON response from /api endpoint.');
    }

    setEngineSource('remote');
    return payload as T;
  } catch (err) {
    if (err instanceof ApiError || err instanceof BackendUnavailableError) throw err;
    if (isAbortError(err)) {
      if (externalSignal?.aborted && !timedOut) {
        throw new DOMException('Request aborted', 'AbortError');
      }
      throw new BackendUnavailableError('The remote physics engine request timed out.');
    }
    throw new BackendUnavailableError('Could not reach the remote physics engine API.');
  } finally {
    globalThis.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

async function runWithLocalFallback<T>(
  path: string,
  init: RequestInit | undefined,
  localFn: (eng: typeof import('./localEngine')) => T | Promise<T>,
  timeoutMs = 30000,
): Promise<T> {
  if (!shouldSkipRemoteTemporarily()) {
    try {
      return await fetchRemote<T>(path, init, timeoutMs);
    } catch (err) {
      if (!(err instanceof BackendUnavailableError)) {
        throw err;
      }
    }
  }

  try {
    setEngineSource('local');
    const eng = await import('./localEngine');
    return await localFn(eng);
  } catch (err) {
    if (err && typeof err === 'object' && 'name' in err && (err as { name?: string }).name === 'LocalEngineError') {
      const le = err as unknown as { message: string; status?: number };
      throw new ApiError(le.message, le.status ?? 422);
    }
    throw err;
  }
}

async function cachedRequest<T>(
  cacheKey: string,
  path: string,
  init: RequestInit | undefined,
  localFn: (eng: typeof import('./localEngine')) => T | Promise<T>,
  timeoutMs = 30000,
): Promise<T> {
  if (init?.signal?.aborted) {
    throw new DOMException('Request aborted', 'AbortError');
  }
  const hit = cacheGet<T>(cacheKey);
  if (hit !== undefined) return hit;
  const data = await runWithLocalFallback<T>(path, init, localFn, timeoutMs);
  cacheSet(cacheKey, data);
  return data;
}

export async function fetchHealth(signal?: AbortSignal): Promise<Health> {
  try {
    return await fetchRemote<Health>('/api/health', { signal }, 4000);
  } catch (err) {
    if (!(err instanceof BackendUnavailableError)) throw err;
    setEngineSource('local');
    const eng = await import('./localEngine');
    return eng.localHealth();
  }
}

export function fetchConstants(signal?: AbortSignal): Promise<Constants> {
  return cachedRequest<Constants>(
    'get:/api/constants',
    '/api/constants',
    { signal },
    (eng) => eng.localConstants(),
  );
}

export async function fetchPresets(signal?: AbortSignal): Promise<Preset[]> {
  const res = await cachedRequest<{ presets: Preset[] }>(
    'get:/api/presets',
    '/api/presets',
    { signal },
    (eng) => ({ presets: eng.localPresets() }),
  );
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
  return runWithLocalFallback<CalculatorResult>(
    '/api/calculator/reduced-mass',
    {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
    },
    (eng) => eng.localCalculateReducedMass(payload),
  );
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
    (eng) => eng.localSimulatePreset(presetId, options),
  );
}

export function runTwoBodySimulation(
  payload: SimulationRequestPayload,
  options: { includeReduced?: boolean } = {},
  signal?: AbortSignal,
): Promise<SimulationResult> {
  return runWithLocalFallback<SimulationResult>(
    '/api/simulation/two-body',
    {
      method: 'POST',
      body: JSON.stringify({ ...payload, ...options }),
      signal,
    },
    (eng) => eng.localSimulateTwoBody(payload, options),
  );
}

export function runReducedMassSimulation(
  payload: SimulationRequestPayload,
  signal?: AbortSignal,
): Promise<SimulationResult> {
  return runWithLocalFallback<SimulationResult>(
    '/api/simulation/reduced-mass',
    {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
    },
    (eng) => eng.localSimulateReducedMass(payload),
  );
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
    (eng) => eng.localComparePreset(presetId, options),
  );
}

export function runCustomComparison(
  payload: SimulationRequestPayload,
  signal?: AbortSignal,
): Promise<CompareResult> {
  return runWithLocalFallback<CompareResult>(
    '/api/simulation/compare',
    {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
    },
    (eng) => eng.localCompareCustom(payload),
  );
}

export async function fetchExperimentIndex(signal?: AbortSignal): Promise<ExperimentSummary[]> {
  const res = await cachedRequest<{ experiments: ExperimentSummary[] }>(
    'get:/api/experiments',
    '/api/experiments',
    { signal },
    (eng) => ({ experiments: eng.localExperimentIndex() }),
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
    (eng) => eng.localRunExperiment(experimentId, parameters),
  );
}

export function runScientificAudit(signal?: AbortSignal, forceRefresh = false): Promise<AuditReport> {
  if (forceRefresh) {
    clientCache.delete('get:/api/audit/run');
  }
  const url = forceRefresh ? '/api/audit/run?refresh=1' : '/api/audit/run';
  return cachedRequest<AuditReport>(
    'get:/api/audit/run',
    url,
    { signal },
    (eng) => eng.localRunAudit(),
    60000,
  );
}
