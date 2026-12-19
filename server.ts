import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants as zlibConstants, gzipSync } from 'node:zlib';
import express, { type Request, type Response } from 'express';
import { G_SI, M_EARTH, M_MOON, M_SUN, MASS_UNITS } from './server/constants.ts';
import { runFullAudit } from './server/audit.ts';
import { ExperimentError, listExperiments, runExperiment } from './server/experiments.ts';
import { SOLVER_LABELS, SUPPORTED_SOLVERS, SolverError } from './server/integrators.ts';
import { getPreset, listPresets, type SolverId } from './server/presets.ts';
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
} from './server/simulation.ts';
import { reducedMass, reducedMassRatio, totalMass, type Vec2 } from './server/twobody.ts';

const APP_VERSION = '1.0.0';
const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(ROOT_DIR, 'frontend');
const DIST_DIR = path.resolve(FRONTEND_DIR, 'dist');
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

function nonFiniteReplacer(_key: string, value: unknown): unknown {
  return typeof value === 'number' && !Number.isFinite(value) ? null : value;
}

interface EncodedPayload {
  raw: string;
  byteLength: number;
  br?: Buffer;
  gz?: Buffer;
}

function encodeJsonPayload(json: string): EncodedPayload {
  const byteLength = Buffer.byteLength(json, 'utf8');
  return { raw: json, byteLength };
}

function serializePayload(value: unknown): EncodedPayload {
  return encodeJsonPayload(JSON.stringify(value, nonFiniteReplacer));
}

function sendEncodedJson(req: Request, res: Response, entry: EncodedPayload, cacheControl?: string): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (cacheControl) {
    res.setHeader('Cache-Control', cacheControl);
  }
  if (entry.byteLength >= 1024) {
    const ae = String(req.headers['accept-encoding'] ?? '');
    if (ae.includes('br')) {
      if (!entry.br) {
        entry.br = brotliCompressSync(entry.raw, {
          params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 4 },
        });
      }
      res.setHeader('Content-Encoding', 'br');
      res.setHeader('Vary', 'Accept-Encoding');
      res.send(entry.br);
      return;
    }
    if (ae.includes('gzip')) {
      if (!entry.gz) {
        entry.gz = gzipSync(entry.raw, { level: 6 });
      }
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.send(entry.gz);
      return;
    }
  }
  res.send(entry.raw);
}

function sendJson(req: Request, res: Response, value: unknown, cacheControl?: string): void {
  sendEncodedJson(req, res, serializePayload(value), cacheControl);
}

const RESPONSE_CACHE_LIMIT = 64;
const responseCache = new Map<string, EncodedPayload>();

function cacheGetPayload(key: string): EncodedPayload | undefined {
  const hit = responseCache.get(key);
  if (!hit) return undefined;
  responseCache.delete(key);
  responseCache.set(key, hit);
  return hit;
}

function cacheSetPayload(key: string, entry: EncodedPayload): void {
  if (responseCache.size >= RESPONSE_CACHE_LIMIT) {
    const oldest = responseCache.keys().next().value;
    if (oldest !== undefined) responseCache.delete(oldest);
  }
  responseCache.set(key, entry);
}

// Pre-serialize static catalog endpoints once at startup
const STATIC_CONSTANTS_PAYLOAD = serializePayload({
  units: 'SI (metre, kilogram, second)',
  G: G_SI,
  G_unit: 'm^3 kg^-1 s^-2',
  massUnits: MASS_UNITS,
  referenceMasses: { earth: M_EARTH, moon: M_MOON, sun: M_SUN },
  solvers: SUPPORTED_SOLVERS.map((id) => ({ id, label: SOLVER_LABELS[id] })),
  dimensions: 2,
});
const STATIC_PRESETS_PAYLOAD = serializePayload({ presets: listPresets() });
const STATIC_EXPERIMENTS_PAYLOAD = serializePayload({ experiments: listExperiments() });
let cachedAuditPayload: EncodedPayload | null = null;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeNumString(raw: string): string {
  return raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, '.')
    .replace(/[−–—]/g, '-')
    .replace(/،/g, '')
    .trim();
}

function parseNum(value: unknown, label: string): number {
  if (typeof value === 'number') {
    if (Number.isFinite(value)) return value;
  } else if (typeof value === 'string') {
    const norm = normalizeNumString(value);
    if (norm !== '' && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(norm)) {
      const n = Number(norm);
      if (Number.isFinite(n)) return n;
    }
  }
  throw new SimulationError(`Invalid finite number for ${label}.`);
}

function parseVec2(value: unknown, label: string): Vec2 {
  if (Array.isArray(value) && value.length >= 2) {
    return [parseNum(value[0], `${label}[0]`), parseNum(value[1], `${label}[1]`)];
  } else if (isPlainObject(value) && 'x' in value && 'y' in value) {
    return [parseNum(value.x, `${label}.x`), parseNum(value.y, `${label}.y`)];
  }
  throw new SimulationError(`Invalid 2D vector for ${label}.`);
}

function requireBodyObject(req: Request): Record<string, unknown> {
  if (req.body === undefined || req.body === null) return {};
  if (!isPlainObject(req.body)) {
    throw new SimulationError('Request body must be a JSON object.');
  }
  return req.body;
}

function configFromBody(body: Record<string, unknown>) {
  return validateConfig({
    m1: parseNum(body.m1, 'm1'),
    m2: parseNum(body.m2, 'm2'),
    r1: parseVec2(body.r1, 'r1'),
    r2: parseVec2(body.r2, 'r2'),
    v1: parseVec2(body.v1, 'v1'),
    v2: parseVec2(body.v2, 'v2'),
    totalTime: parseNum(body.totalTime, 'totalTime'),
    dt: parseNum(body.dt, 'dt'),
    solver: (typeof body.solver === 'string' ? body.solver : 'rk4') as SolverId,
    G: body.G !== undefined ? parseNum(body.G, 'G') : G_SI,
    rtol: body.rtol !== undefined ? parseNum(body.rtol, 'rtol') : 1e-10,
    atol: body.atol !== undefined ? parseNum(body.atol, 'atol') : 1e-12,
    collisionRadius: body.collisionRadius !== undefined ? parseNum(body.collisionRadius, 'collisionRadius') : 0,
    body1Radius: body.body1Radius !== undefined ? parseNum(body.body1Radius, 'body1Radius') : 0,
    body2Radius: body.body2Radius !== undefined ? parseNum(body.body2Radius, 'body2Radius') : 0,
    sampleLimit: body.sampleLimit !== undefined ? parseNum(body.sampleLimit, 'sampleLimit') : 900,
  });
}

function configFromPresetBody(body: Record<string, unknown>) {
  const presetId = typeof body.presetId === 'string' ? body.presetId : '';
  const preset = getPreset(presetId);
  const overrides: Partial<{ solver: SolverId; totalTime: number; dt: number }> = {};
  if (body.solver !== undefined && body.solver !== null && body.solver !== '') {
    if (typeof body.solver !== 'string') {
      throw new SimulationError('solver must be a valid solver identifier string.');
    }
    overrides.solver = body.solver as SolverId;
  }
  if (body.timeScale !== undefined && body.timeScale !== null) {
    const scale = parseNum(body.timeScale, 'timeScale');
    if (scale <= 0 || scale > 50) {
      throw new SimulationError('timeScale must be between 0 and 50.');
    }
    overrides.totalTime = preset.totalTime * scale;
  }
  if (body.stepScale !== undefined && body.stepScale !== null) {
    const scale = parseNum(body.stepScale, 'stepScale');
    if (scale <= 0 || scale > 100) {
      throw new SimulationError('stepScale must be between 0 and 100.');
    }
    overrides.dt = preset.dt * scale;
  }
  return configFromPreset(preset, overrides);
}

function handleApiError(res: Response, err: unknown) {
  if (err instanceof SimulationError || err instanceof SolverError) {
    return res.status(422).json({ detail: err.message, error: 'simulation_error' });
  }
  if (err instanceof ExperimentError) {
    return res.status(422).json({ detail: err.message, error: 'experiment_error' });
  }
  if (err instanceof Error && err.message.startsWith('Unknown preset')) {
    return res.status(404).json({ detail: err.message, error: 'not_found' });
  }
  const message = err instanceof Error ? err.message : 'Unexpected server error.';
  return res.status(400).json({ detail: message, error: 'bad_request' });
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((req: Request, res: Response, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (req.path.startsWith('/api')) {
      res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      if (req.method === 'OPTIONS') {
        return res.status(204).end();
      }
    }
    next();
  });
  app.use(express.json({ limit: '256kb' }));
  app.use((err: unknown, _req: Request, res: Response, next: (err?: unknown) => void) => {
    if (err instanceof SyntaxError || (isPlainObject(err) && err.type === 'entity.parse.failed')) {
      return res.status(400).json({ error: 'invalid_json', detail: 'Malformed JSON request body.' });
    }
    if (isPlainObject(err) && err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'payload_too_large', detail: 'Request body exceeds 256 KB limit.' });
    }
    return next(err);
  });

  // System endpoints
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'ORBITLAB Physics API',
      version: APP_VERSION,
      engine: 'Node.js + TypeScript Physics Engine',
      python: 'n/a',
      numpy: 'n/a',
      scipy: 'n/a',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/constants', (req: Request, res: Response) => {
    sendEncodedJson(req, res, STATIC_CONSTANTS_PAYLOAD, 'public, max-age=3600');
  });

  app.get('/api/presets', (req: Request, res: Response) => {
    sendEncodedJson(req, res, STATIC_PRESETS_PAYLOAD, 'public, max-age=3600');
  });

  // Calculator
  app.post('/api/calculator/reduced-mass', (req: Request, res: Response) => {
    try {
      const body = requireBodyObject(req);
      const m1Input = parseNum(body.m1, 'm1');
      const m2Input = parseNum(body.m2, 'm2');
      const unit = typeof body.unit === 'string' ? body.unit : 'kg';
      const factor = Object.prototype.hasOwnProperty.call(MASS_UNITS, unit) ? MASS_UNITS[unit] : undefined;
      if (!factor) {
        return res.status(422).json({ detail: `Unsupported mass unit '${unit}'.`, error: 'validation_error' });
      }
      if (!Number.isFinite(m1Input) || !Number.isFinite(m2Input) || m1Input <= 0 || m2Input <= 0) {
        return res.status(422).json({ detail: 'Masses must be finite, strictly positive numbers.', error: 'validation_error' });
      }
      const m1 = m1Input * factor;
      const m2 = m2Input * factor;
      if (!Number.isFinite(m1) || !Number.isFinite(m2)) {
        return res.status(422).json({
          detail: 'Converted SI mass values exceed finite IEEE-754 limits.',
          error: 'validation_error',
        });
      }
      const M = totalMass(m1, m2);
      if (!Number.isFinite(M) || M <= 0) {
        return res.status(422).json({
          detail: 'Total mass exceeds finite IEEE-754 limits.',
          error: 'validation_error',
        });
      }
      const mu = reducedMass(m1, m2);
      if (!Number.isFinite(mu) || mu <= 0) {
        return res.status(422).json({
          detail: 'Calculated reduced mass exceeds finite IEEE-754 limits.',
          error: 'validation_error',
        });
      }
      const ratio = reducedMassRatio(m1, m2);

      const fmt = (x: number) => Number(x.toPrecision(6)).toString();
      const steps = [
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
      ];

      sendJson(req, res, {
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
        steps,
      });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // Simulation endpoints
  app.post('/api/simulation/two-body', (req: Request, res: Response) => {
    try {
      const body = requireBodyObject(req);
      const cfg = configFromBody(body);
      const start = performance.now();
      const result = simulateTwoBody(cfg);
      const out = serializeTwoBody(result);
      if (body.includeReduced) {
        try {
          const reduced = simulateReducedMass(cfg);
          const reducedIdx = sampleIndices(reduced.time.length, cfg.sampleLimit);
          const rSer = serializeReducedMass(reduced);
          const runtimeMs = performance.now() - start;
          return sendJson(req, res, {
            ...out,
            reducedModel: {
              relative: roundList2D(reducedIdx.map((i) => reduced.r[i])),
              relativeVelocity: roundList2D(reducedIdx.map((i) => reduced.v[i])),
              energyDrift: rSer.energyDrift,
              angularMomentumDrift: rSer.angularMomentumDrift,
            },
            runtimeMs,
          });
        } catch {
          // If reduced-mass overlay fails independently, still return the valid two-body result
        }
      }
      sendJson(req, res, out);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/simulation/reduced-mass', (req: Request, res: Response) => {
    try {
      const body = requireBodyObject(req);
      const cfg = configFromBody(body);
      const result = simulateReducedMass(cfg);
      sendJson(req, res, serializeReducedMass(result));
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/simulation/preset', (req: Request, res: Response) => {
    try {
      const body = requireBodyObject(req);
      const cfg = configFromPresetBody(body);
      const presetId = typeof body.presetId === 'string' ? body.presetId : '';
      const cacheKey = `preset:${presetId}:${cfg.solver}:${cfg.totalTime}:${cfg.dt}:${cfg.sampleLimit}`;
      const cached = cacheGetPayload(cacheKey);
      if (cached) {
        return sendEncodedJson(req, res, cached);
      }

      const start = performance.now();
      const simBody = simulateTwoBody(cfg);
      const reduced = simulateReducedMass(cfg);
      const runtimeMs = performance.now() - start;
      const out = serializeTwoBody(simBody);
      const reducedIdx = sampleIndices(reduced.time.length, cfg.sampleLimit);
      const rSer = serializeReducedMass(reduced);
      const payload = serializePayload({
        ...out,
        reducedModel: {
          relative: roundList2D(reducedIdx.map((i) => reduced.r[i])),
          relativeVelocity: roundList2D(reducedIdx.map((i) => reduced.v[i])),
          energyDrift: rSer.energyDrift,
          angularMomentumDrift: rSer.angularMomentumDrift,
        },
        runtimeMs,
        presetId,
      });
      cacheSetPayload(cacheKey, payload);
      sendEncodedJson(req, res, payload);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/simulation/compare', (req: Request, res: Response) => {
    try {
      const body = requireBodyObject(req);
      const isPreset = body.presetId !== undefined;
      const cfg = isPreset ? configFromPresetBody(body) : configFromBody(body);
      if (isPreset) {
        const presetId = typeof body.presetId === 'string' ? body.presetId : '';
        const cacheKey = `compare:${presetId}:${cfg.solver}:${cfg.totalTime}:${cfg.dt}:${cfg.sampleLimit}`;
        const cached = cacheGetPayload(cacheKey);
        if (cached) {
          return sendEncodedJson(req, res, cached);
        }
        const payload = serializePayload(compareModels(cfg));
        cacheSetPayload(cacheKey, payload);
        return sendEncodedJson(req, res, payload);
      }
      sendJson(req, res, compareModels(cfg));
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // Experiments
  app.get('/api/experiments', (req: Request, res: Response) => {
    sendEncodedJson(req, res, STATIC_EXPERIMENTS_PAYLOAD, 'public, max-age=3600');
  });

  app.post('/api/experiments/:experimentId/run', (req: Request, res: Response) => {
    try {
      const experimentId = req.params.experimentId;
      const body = requireBodyObject(req);
      const rawParams = body.parameters;
      if (rawParams !== undefined && !isPlainObject(rawParams)) {
        throw new ExperimentError('Experiment parameters must be a JSON object.');
      }
      const cleanParams: Record<string, number> = {};
      if (rawParams) {
        for (const [k, v] of Object.entries(rawParams)) {
          if (v !== undefined && v !== null) {
            cleanParams[k] = parseNum(v, `parameters.${k}`);
          }
        }
      }
      const paramEntries = Object.entries(cleanParams).sort(([a], [b]) => a.localeCompare(b));
      const cacheKey = `exp:${experimentId}:${JSON.stringify(paramEntries)}`;
      const cached = cacheGetPayload(cacheKey);
      if (cached) {
        return sendEncodedJson(req, res, cached);
      }
      const payload = serializePayload(runExperiment(experimentId, cleanParams));
      cacheSetPayload(cacheKey, payload);
      sendEncodedJson(req, res, payload);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // Scientific Audit & QA
  app.get('/api/audit/run', (req: Request, res: Response) => {
    try {
      const refresh = req.query.refresh === '1';
      if (!refresh && cachedAuditPayload) {
        return sendEncodedJson(req, res, cachedAuditPayload);
      }
      const payload = serializePayload(runFullAudit());
      cachedAuditPayload = payload;
      sendEncodedJson(req, res, payload);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // Explicit JSON 404 for unknown /api/* endpoints before SPA fallback
  app.all('/api/{*splat}', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'not_found', detail: 'Unknown API endpoint.' });
  });

  // Mount Vite dev middleware in dev, or serve prebuilt frontend/dist in production / omit-dev envs
  const distIndexPath = path.resolve(DIST_DIR, 'index.html');
  const hasDist = fs.existsSync(distIndexPath);
  const preferProd =
    process.env.NODE_ENV === 'production' ||
    process.argv.includes('--prod') ||
    process.env.npm_lifecycle_event === 'start';

  let viteMod: typeof import('vite') | null = null;
  if (!(preferProd && hasDist)) {
    try {
      viteMod = await import('vite');
    } catch {
      viteMod = null;
    }
  }

  const serveStaticDist = hasDist && (preferProd || !viteMod);

  if (!serveStaticDist) {
    if (!viteMod) {
      throw new Error(
        'Neither Vite dev dependencies nor a built frontend/dist/index.html were found. Run `npm run build` first.',
      );
    }
    const vite = await viteMod.createServer({
      configFile: path.resolve(FRONTEND_DIR, 'vite.config.ts'),
      server: { middlewareMode: true, allowedHosts: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8 still calls transport.connect(...) inside /@vite/client when HMR is disabled.
    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) return next();
        const patched = result.code.replace(
          /^\s*transport\.connect\(createHMRHandler\(handleMessage\)\);\s*$/m,
          '// HMR WebSocket disabled in preview runtime',
        );
        res.type('application/javascript').send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      '/assets',
      express.static(path.resolve(DIST_DIR, 'assets'), {
        maxAge: '1y',
        immutable: true,
      }),
    );
    app.use(
      express.static(DIST_DIR, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(distIndexPath);
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`ORBITLAB server listening at http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ORBITLAB server:', err);
  process.exit(1);
});
