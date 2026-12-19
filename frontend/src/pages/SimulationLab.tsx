import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Play,
  Pause,
  RotateCcw,
  Trash2,
  Download,
  Upload,
  GitCompareArrows,
  Box,
  LineChart as ChartIcon,
  AlertTriangle,
} from 'lucide-react';
import { OrbitScene, type CameraPreset } from '../three/OrbitScene';
import { PlotlyChart } from '../components/PlotlyChart';
import { AlertBox, MetricItem, SectionHeading, SuccessBanner } from '../components/UiPrimitives';
import { fetchPresets, isAbortError, runPresetSimulation, runTwoBodySimulation } from '../lib/api';
import { exportCsv, exportJson } from '../lib/export';
import {
  ORBIT_CLASS_AR,
  PHYSICS_COLORS,
  PRESET_AR,
  SOLVER_META,
  SOLVER_ORDER_IDS,
} from '../lib/metadata';
import { formatDuration, formatSci, isVec2, parseStrictNumber } from '../lib/utils';
import type { Preset, SimulationRequestPayload, SimulationResult, SolverId } from '../types';

const SPEEDS = [0.25, 0.5, 1, 2, 4];
const MIN_STEPS = 20;
const MAX_STEPS = 400_000;

const CAMERA_LABEL_AR: Record<CameraPreset, string> = {
  perspective: 'منظور',
  top: 'علوي',
  side: 'جانبي',
};

function translateSimError(message: string): string {
  if (/same position/i.test(message)) {
    return 'لا يمكن أن يبدأ الجسمان في الموضع نفسه. غيّر إحداثيات r₁ أو r₂ بحيث تكون المسافة بينهما أكبر من الصفر.';
  }
  if (/already less than or equal to the collision radius/i.test(message)) {
    return 'المسافة الابتدائية بين الجسمين أصغر من أو تساوي نصف قطر التصادم المحدد. زِد المسافة الابتدائية أو قلّل نصف قطر التصادم.';
  }
  if (/collided|zero separation/i.test(message)) {
    return 'تصادم الجسمان أو اقتربا من مسافة صفرية أثناء المحاكاة. أضف سرعة مماسية، أو قلّل خطوة الزمن Δt، أو قصّر الزمن الكلي.';
  }
  if (/numerical divergence|step size became invalid|could not advance/i.test(message)) {
    return 'حدث تباعد عددي أثناء التكامل. قلّل خطوة الزمن Δt، أو بدّل المكامل إلى DOP853، أو راجع قيم الكتل والسرعات الابتدائية.';
  }
  if (/smaller than the total simulation time/i.test(message)) {
    return 'يجب أن تكون خطوة الزمن Δt أصغر من الزمن الكلي للمحاكاة.';
  }
  if (/produces only/i.test(message)) {
    return `عدد الخطوات قليل جداً. قلّل Δt أو زد الزمن الكلي ليصبح عدد الخطوات ${MIN_STEPS} على الأقل.`;
  }
  if (/above the limit/i.test(message)) {
    return `عدد الخطوات يتجاوز الحد الأقصى المسموح (${MAX_STEPS.toLocaleString('en-US')}). زد Δt أو قلّل الزمن الكلي.`;
  }
  if (/tolerances rtol and atol/i.test(message)) {
    return 'يجب أن تكون قيم الدقة rtol و atol أرقاماً موجبة منتهية.';
  }
  if (/fewer than 2 valid states/i.test(message)) {
    return 'لم يُنتج التكامل عدداً كافياً من النقاط الصالحة. راجع المسافة الابتدائية والسرعات وخطوة الزمن.';
  }
  if (/timed out/i.test(message)) {
    return 'انتهت مهلة حساب المحاكاة. جرّب زيادة خطوة الزمن Δt أو تقليل الزمن الكلي ثم أعد المحاولة.';
  }
  if (/could not reach/i.test(message)) {
    return 'تعذّر الاتصال بمحرك الفيزياء. تأكد من عمل الخادم ثم أعد المحاولة.';
  }
  return message;
}

export default function SimulationLab() {
  const navigate = useNavigate();
  const reqIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState('circular');
  const [solver, setSolver] = useState<SolverId>('rk4');
  const [sim, setSim] = useState<SimulationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCanRetry, setErrorCanRetry] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [form, setForm] = useState({
    m1: '5.9722e24',
    m2: '7.342e22',
    r1x: '0',
    r1y: '0',
    r2x: '3.844e8',
    r2y: '0',
    v1x: '0',
    v1y: '0',
    v2x: '0',
    v2y: '1022',
    totalTime: '2360591',
    dt: '1967',
    G: '6.6743e-11',
    collisionRadius: '0',
    rtol: '1e-10',
    atol: '1e-12',
  });

  // Playback & visualization controls
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('perspective');
  const [playing, setPlaying] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [progress, setProgress] = useState(0);

  // Layer toggles
  const [showTrajectories, setShowTrajectories] = useState(true);
  const [showVectors, setShowVectors] = useState(true);
  const [showDistanceLine, setShowDistanceLine] = useState(true);
  const [showCoordinates, setShowCoordinates] = useState(true);
  const [showReducedGhost, setShowReducedGhost] = useState(false);
  const [showGrid, setShowGrid] = useState(true);

  const syncForm = useCallback((cfg: SimulationResult['config']) => {
    setForm({
      m1: String(cfg.m1),
      m2: String(cfg.m2),
      r1x: String(cfg.r1[0]),
      r1y: String(cfg.r1[1]),
      r2x: String(cfg.r2[0]),
      r2y: String(cfg.r2[1]),
      v1x: String(cfg.v1[0]),
      v1y: String(cfg.v1[1]),
      v2x: String(cfg.v2[0]),
      v2y: String(cfg.v2[1]),
      totalTime: String(cfg.totalTime),
      dt: String(cfg.dt),
      G: String(cfg.G),
      collisionRadius: String(cfg.collisionRadius ?? 0),
      rtol: String(cfg.rtol ?? 1e-10),
      atol: String(cfg.atol ?? 1e-12),
    });
  }, []);

  const updateField = useCallback(
    (key: keyof typeof form, value: string) => {
      setForm((f) => ({ ...f, [key]: value }));
      setSelectedPresetId((prev) => (prev === 'custom' ? prev : 'custom'));
      if (error) {
        setError(null);
        setErrorCanRetry(false);
      }
    },
    [error],
  );

  const loadPreset = useCallback(
    async (presetId: string, overrideSolver?: SolverId, autoPlay = true) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      const reqId = ++reqIdRef.current;
      setLoading(true);
      setError(null);
      setErrorCanRetry(false);
      setStatusMsg(null);
      try {
        const res = await runPresetSimulation(presetId, { solver: overrideSolver }, ctrl.signal);
        if (reqId !== reqIdRef.current) return;
        setSim(res);
        setSelectedPresetId(presetId);
        setSolver(res.solver);
        syncForm(res.config);
        setProgress(0);
        setHasStarted(autoPlay);
        setPlaying(autoPlay);
        const presetName = PRESET_AR[presetId]?.name ?? presetId;
        setStatusMsg(
          `تم تحميل «${presetName}» وتكامل ${res.steps} خطوة باستخدام ${SOLVER_META[res.solver].name}.`,
        );
      } catch (err) {
        if (reqId !== reqIdRef.current || isAbortError(err)) return;
        setError(translateSimError((err as Error).message));
        setErrorCanRetry(true);
      } finally {
        if (reqId === reqIdRef.current) {
          setLoading(false);
        }
      }
    },
    [syncForm],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    fetchPresets(ctrl.signal)
      .then((list) => setPresets(list))
      .catch(() => {});
    loadPreset('circular', 'rk4', true);
    return () => {
      ctrl.abort();
      reqIdRef.current++;
      abortRef.current?.abort();
    };
  }, [loadPreset]);

  useEffect(() => {
    if (!playing || !sim || !sim.series.time || sim.series.time.length < 2) return;
    let raf = 0;
    let last = performance.now();
    let lastCommit = last;
    let accDt = 0;
    const minIntervalMs = viewMode === '2d' ? 50 : 16;
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      accDt += dt;
      if (now - lastCommit >= minIntervalMs) {
        const stepDt = accDt;
        accDt = 0;
        lastCommit = now;
        setProgress((prev) => {
          const base = Number.isFinite(prev) ? prev : 0;
          const next = base + stepDt * 0.08 * speed;
          return next >= 1 ? 0 : next;
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, sim, viewMode]);

  const buildPayloadFromForm = (): SimulationRequestPayload | null => {
    const positiveFields: Array<[keyof typeof form, string]> = [
      ['m1', 'الكتلة الأولى m₁'],
      ['m2', 'الكتلة الثانية m₂'],
      ['totalTime', 'الزمن الكلي'],
      ['dt', 'خطوة الزمن Δt'],
      ['G', 'ثابت الجذب G'],
    ];
    if (solver === 'dop853') {
      positiveFields.push(['rtol', 'الدقة النسبية rtol'], ['atol', 'الدقة المطلقة atol']);
    }

    const parsed: Partial<Record<keyof typeof form, number>> = {};

    for (const [key, label] of positiveFields) {
      const v = parseStrictNumber(form[key]);
      if (v === null || v <= 0) {
        setStatusMsg(null);
        setErrorCanRetry(false);
        setError(`يرجى إدخال قيمة رقمية موجبة صالحة في حقل «${label}».`);
        return null;
      }
      parsed[key] = v;
    }

    const vecFields: Array<[keyof typeof form, string]> = [
      ['r1x', 'موضع الجسم ١ (r₁x)'],
      ['r1y', 'موضع الجسم ١ (r₁y)'],
      ['r2x', 'موضع الجسم ٢ (r₂x)'],
      ['r2y', 'موضع الجسم ٢ (r₂y)'],
      ['v1x', 'سرعة الجسم ١ (Vx)'],
      ['v1y', 'سرعة الجسم ١ (Vy)'],
      ['v2x', 'سرعة الجسم ٢ (Vx)'],
      ['v2y', 'سرعة الجسم ٢ (Vy)'],
    ];
    for (const [key, label] of vecFields) {
      const v = parseStrictNumber(form[key]);
      if (v === null) {
        setStatusMsg(null);
        setErrorCanRetry(false);
        setError(`يرجى إدخال رقم صالح في حقل «${label}» (لا يُسمح بتركه فارغاً).`);
        return null;
      }
      parsed[key] = v;
    }

    const m1 = parsed.m1!;
    const m2 = parsed.m2!;
    const totalTime = parsed.totalTime!;
    const dt = parsed.dt!;
    const G = parsed.G!;
    const r1: [number, number] = [parsed.r1x!, parsed.r1y!];
    const r2: [number, number] = [parsed.r2x!, parsed.r2y!];
    const v1: [number, number] = [parsed.v1x!, parsed.v1y!];
    const v2: [number, number] = [parsed.v2x!, parsed.v2y!];
    const rtol = solver === 'dop853' ? parsed.rtol! : parseStrictNumber(form.rtol) ?? 1e-10;
    const atol = solver === 'dop853' ? parsed.atol! : parseStrictNumber(form.atol) ?? 1e-12;
    const colText = form.collisionRadius.trim();
    const collisionRadius = colText === '' ? 0 : parseStrictNumber(colText);

    if (collisionRadius === null || collisionRadius < 0) {
      setStatusMsg(null);
      setErrorCanRetry(false);
      setError('يجب أن يكون نصف قطر التصادم رقماً غير سالب (0 لتعطيل التوقف عند التصادم).');
      return null;
    }

    const r0Sep = Math.hypot(r1[0] - r2[0], r1[1] - r2[1]);
    if (r0Sep <= 0) {
      setStatusMsg(null);
      setErrorCanRetry(false);
      setError('لا يمكن أن يبدأ الجسمان في الموضع نفسه. غيّر إحداثيات r₁ أو r₂.');
      return null;
    }
    if (collisionRadius > 0 && r0Sep <= collisionRadius) {
      setStatusMsg(null);
      setErrorCanRetry(false);
      setError('المسافة الابتدائية أصغر من أو تساوي نصف قطر التصادم المحدد.');
      return null;
    }
    if (dt >= totalTime) {
      setStatusMsg(null);
      setErrorCanRetry(false);
      setError('يجب أن تكون خطوة الزمن Δt أصغر من الزمن الكلي للمحاكاة.');
      return null;
    }
    const steps = totalTime / dt;
    if (!Number.isFinite(steps) || steps < MIN_STEPS) {
      setStatusMsg(null);
      setErrorCanRetry(false);
      setError(`عدد الخطوات (${Number.isFinite(steps) ? Math.floor(steps) : 0}) قليل جداً. يجب أن يكون ${MIN_STEPS} خطوة على الأقل.`);
      return null;
    }
    if (steps > MAX_STEPS) {
      setStatusMsg(null);
      setErrorCanRetry(false);
      setError(`عدد الخطوات (${Math.round(steps).toLocaleString('en-US')}) يتجاوز الحد الأقصى (${MAX_STEPS.toLocaleString('en-US')}). زد Δt أو قلّل الزمن الكلي.`);
      return null;
    }

    return {
      m1,
      m2,
      r1,
      r2,
      v1,
      v2,
      totalTime,
      dt,
      solver,
      G,
      collisionRadius,
      rtol: rtol > 0 ? rtol : 1e-10,
      atol: atol > 0 ? atol : 1e-12,
    };
  };

  const executePayload = async (payload: SimulationRequestPayload, sourceLabel?: string) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    setErrorCanRetry(false);
    setStatusMsg(null);
    try {
      const res = await runTwoBodySimulation(payload, { includeReduced: true }, ctrl.signal);
      if (reqId !== reqIdRef.current) return;
      setSim(res);
      setSolver(res.solver);
      syncForm(res.config);
      setSelectedPresetId('custom');
      setProgress(0);
      setHasStarted(true);
      setPlaying(true);
      const prefix = sourceLabel ? `${sourceLabel}: ` : '';
      setStatusMsg(
        `${prefix}تم حساب ${res.steps} خطوة خلال ${res.runtimeMs.toFixed(1)} مللي ثانية (${SOLVER_META[res.solver].name}).`,
      );
    } catch (err) {
      if (reqId !== reqIdRef.current || isAbortError(err)) return;
      setError(translateSimError((err as Error).message));
      setErrorCanRetry(true);
    } finally {
      if (reqId === reqIdRef.current) {
        setLoading(false);
      }
    }
  };

  const handleStart = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const payload = buildPayloadFromForm();
    if (!payload) return;
    await executePayload(payload);
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const raw = JSON.parse(text) as unknown;
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        throw new Error('صيغة ملف JSON غير صالحة: يجب أن يكون كائناً يحتوي على إعدادات المحاكاة.');
      }
      const root = raw as Record<string, unknown>;
      const src =
        root.config && typeof root.config === 'object' && !Array.isArray(root.config)
          ? (root.config as Record<string, unknown>)
          : root;

      const num = (v: unknown, name: string) => {
        if (typeof v === 'number' && Number.isFinite(v)) return v;
        if (typeof v === 'string') {
          const parsedVal = parseStrictNumber(v);
          if (parsedVal !== null) return parsedVal;
        }
        throw new Error(`الحقل «${name}» مفقود أو غير صالح في الملف المستورد.`);
      };
      const vec = (v: unknown, name: string): [number, number] => {
        if (Array.isArray(v) && v.length >= 2) {
          return [num(v[0], `${name}[0]`), num(v[1], `${name}[1]`)];
        }
        if (v && typeof v === 'object' && 'x' in v && 'y' in v) {
          return [num((v as { x: unknown }).x, `${name}.x`), num((v as { y: unknown }).y, `${name}.y`)];
        }
        throw new Error(`المتجه ثنائي الأبعاد «${name}» غير صالح في الملف المستورد.`);
      };

      const candidateSolver =
        typeof src.solver === 'string' && SOLVER_ORDER_IDS.includes(src.solver as SolverId)
          ? (src.solver as SolverId)
          : solver;
      const payload: SimulationRequestPayload = {
        m1: num(src.m1, 'm1'),
        m2: num(src.m2, 'm2'),
        r1: vec(src.r1, 'r1'),
        r2: vec(src.r2, 'r2'),
        v1: vec(src.v1, 'v1'),
        v2: vec(src.v2, 'v2'),
        totalTime: num(src.totalTime, 'totalTime'),
        dt: num(src.dt, 'dt'),
        solver: candidateSolver,
        G: src.G !== undefined ? num(src.G, 'G') : 6.6743e-11,
        collisionRadius: src.collisionRadius !== undefined ? num(src.collisionRadius, 'collisionRadius') : 0,
        rtol: src.rtol !== undefined ? num(src.rtol, 'rtol') : 1e-10,
        atol: src.atol !== undefined ? num(src.atol, 'atol') : 1e-12,
      };
      if (payload.m1 <= 0 || payload.m2 <= 0 || payload.G <= 0 || payload.totalTime <= 0 || payload.dt <= 0) {
        throw new Error('الكتل و G و totalTime و dt يجب أن تكون موجبة تماماً.');
      }
      if ((payload.collisionRadius ?? 0) < 0) {
        throw new Error('لا يمكن أن يكون نصف قطر التصادم سالباً.');
      }
      await executePayload(payload, 'تم استيراد السيناريو');
    } catch (err) {
      setStatusMsg(null);
      setErrorCanRetry(false);
      setError(err instanceof SyntaxError ? 'تعذر قراءة ملف JSON: الملف تالف أو غير صالح.' : (err as Error).message);
    }
  };

  const handleReset = () => {
    if (selectedPresetId !== 'custom' && presets.some((p) => p.id === selectedPresetId)) {
      loadPreset(selectedPresetId, solver, false);
    } else {
      setProgress(0);
      setPlaying(false);
      setError(null);
      setErrorCanRetry(false);
    }
  };

  const handleRestart = () => {
    if (!sim) return;
    setProgress(0);
    setHasStarted(true);
    setPlaying(true);
  };

  const handleClear = () => {
    reqIdRef.current++;
    abortRef.current?.abort();
    setLoading(false);
    setSim(null);
    setError(null);
    setErrorCanRetry(false);
    setPlaying(false);
    setHasStarted(false);
    setProgress(0);
    setStatusMsg('تم مسح المحاكاة النشطة. أدخل قيماً جديدة أو اختر نظاماً مرجعياً ثم اضغط «تشغيل».');
  };

  const handleSendToCompare = () => {
    if (selectedPresetId !== 'custom') {
      navigate('/compare', { state: { presetId: selectedPresetId, solver } });
    } else {
      const payload = buildPayloadFromForm();
      if (payload) {
        navigate('/compare', { state: { customPayload: payload } });
      }
    }
  };

  const handleExportCsv = () => {
    if (!sim) return;
    const s = sim.series;
    exportCsv(
      [
        't_s',
        'r1x_m',
        'r1y_m',
        'r2x_m',
        'r2y_m',
        'com_x_m',
        'com_y_m',
        'rel_x_m',
        'rel_y_m',
        'separation_m',
        'rel_speed_ms',
        'force_N',
        'energy_J',
        'kinetic_J',
        'potential_J',
        'angular_momentum_kgm2s',
        'Px_kgms',
        'Py_kgms',
        'P_mag_kgms',
      ],
      s.time.map((t, i) => [
        t,
        s.r1[i]?.[0],
        s.r1[i]?.[1],
        s.r2[i]?.[0],
        s.r2[i]?.[1],
        s.com[i]?.[0],
        s.com[i]?.[1],
        s.relative[i]?.[0],
        s.relative[i]?.[1],
        s.separation[i],
        s.relativeSpeed[i],
        s.force[i],
        s.energy[i],
        s.kineticEnergy?.[i] ?? null,
        s.potentialEnergy?.[i] ?? null,
        s.angularMomentum[i],
        s.linearMomentum?.[i]?.[0] ?? null,
        s.linearMomentum?.[i]?.[1] ?? null,
        s.linearMomentumMagnitude?.[i] ?? null,
      ]),
      `orbitlab_simulation_${selectedPresetId}_${sim.solver}.csv`,
    );
  };

  const frameIdx = useMemo(() => {
    if (!sim || !Array.isArray(sim.series.time) || !sim.series.time.length) return 0;
    const safeP = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
    return Math.min(sim.series.time.length - 1, Math.floor(safeP * (sim.series.time.length - 1)));
  }, [sim, progress]);

  const live = useMemo(() => {
    if (!sim) return null;
    const s = sim.series;
    const r1 = s.r1?.[frameIdx];
    const r2 = s.r2?.[frameIdx];
    const com = s.com?.[frameIdx];
    return {
      t: Number.isFinite(s.time?.[frameIdx]) ? s.time[frameIdx] : 0,
      sep: Number.isFinite(s.separation?.[frameIdx]) ? s.separation[frameIdx] : 0,
      vRel: Number.isFinite(s.relativeSpeed?.[frameIdx]) ? s.relativeSpeed[frameIdx] : 0,
      force: Number.isFinite(s.force?.[frameIdx]) ? s.force[frameIdx] : 0,
      r1: isVec2(r1) ? r1 : ([0, 0] as [number, number]),
      r2: isVec2(r2) ? r2 : ([0, 0] as [number, number]),
      com: isVec2(com) ? com : ([0, 0] as [number, number]),
      energy: Number.isFinite(s.energy?.[frameIdx]) ? s.energy[frameIdx] : 0,
      angularMomentum: Number.isFinite(s.angularMomentum?.[frameIdx]) ? s.angularMomentum[frameIdx] : 0,
    };
  }, [sim, frameIdx]);

  const massRatio = sim
    ? Math.min(sim.config.m1, sim.config.m2) / Math.max(sim.config.m1, sim.config.m2)
    : 0.25;

  const activePresetInfo =
    selectedPresetId !== 'custom'
      ? PRESET_AR[selectedPresetId]?.description ??
        presets.find((p) => p.id === selectedPresetId)?.description
      : null;

  const staticCharts = useMemo(() => {
    if (!sim) return null;
    const s = sim.series;
    const r1Valid = s.r1.filter(isVec2);
    const r2Valid = s.r2.filter(isVec2);
    const comValid = s.com.filter(isVec2);
    const relValid = s.relative.filter(isVec2);
    const r1x = r1Valid.map((p) => p[0]);
    const r1y = r1Valid.map((p) => p[1]);
    const r2x = r2Valid.map((p) => p[0]);
    const r2y = r2Valid.map((p) => p[1]);

    return {
      r1x,
      r1y,
      r2x,
      r2y,
      orbitalTraces: [
        {
          x: r1x,
          y: r1y,
          name: 'الجسم ١ (r₁)',
          type: 'scatter',
          mode: 'lines',
          line: { color: PHYSICS_COLORS.body1, width: 2 },
        },
        {
          x: r2x,
          y: r2y,
          name: 'الجسم ٢ (r₂)',
          type: 'scatter',
          mode: 'lines',
          line: { color: PHYSICS_COLORS.body2, width: 2 },
        },
        {
          x: comValid.map((p) => p[0]),
          y: comValid.map((p) => p[1]),
          name: 'مركز الكتلة (R)',
          type: 'scatter',
          mode: 'lines',
          line: { color: PHYSICS_COLORS.com, width: 1.5, dash: 'dot' },
        },
      ],
      relativeTraces: [
        {
          x: relValid.map((p) => p[0]),
          y: relValid.map((p) => p[1]),
          name: 'r(t) = r₁ − r₂',
          type: 'scatter',
          mode: 'lines',
          line: { color: PHYSICS_COLORS.reduced, width: 2.2 },
        },
        {
          x: [0],
          y: [0],
          name: 'الأصل (m₂)',
          type: 'scatter',
          mode: 'markers',
          marker: { color: PHYSICS_COLORS.body2, size: 9 },
        },
      ],
      energyTraces: [
        {
          x: s.time,
          y: s.energy,
          name: 'E (الكلية)',
          type: 'scatter',
          mode: 'lines',
          line: { color: PHYSICS_COLORS.energy, width: 2.3 },
        },
        ...(s.kineticEnergy
          ? [
              {
                x: s.time,
                y: s.kineticEnergy,
                name: 'K (الحركية)',
                type: 'scatter' as const,
                mode: 'lines' as const,
                line: { color: '#38bdf8', width: 1.5, dash: 'dot' as const },
              },
            ]
          : []),
        ...(s.potentialEnergy
          ? [
              {
                x: s.time,
                y: s.potentialEnergy,
                name: 'U (الكامنة)',
                type: 'scatter' as const,
                mode: 'lines' as const,
                line: { color: '#fb7185', width: 1.5, dash: 'dot' as const },
              },
            ]
          : []),
      ],
      angularMomentumTraces: [
        {
          x: s.time,
          y: s.angularMomentum,
          name: 'L_z(t)',
          type: 'scatter',
          mode: 'lines',
          line: { color: PHYSICS_COLORS.momentum, width: 2 },
        },
      ],
      linearMomentumTraces: s.linearMomentumMagnitude
        ? [
            {
              x: s.time,
              y: s.linearMomentumMagnitude,
              name: '|P(t)|',
              type: 'scatter',
              mode: 'lines',
              line: { color: '#a78bfa', width: 2 },
            },
          ]
        : null,
      separationTraces: [
        {
          x: s.time,
          y: s.separation,
          name: 'r(t) (m)',
          type: 'scatter',
          mode: 'lines',
          line: { color: '#38bdf8', width: 2 },
        },
      ],
      speedTraces: [
        {
          x: s.time,
          y: s.relativeSpeed,
          name: 'v(t) (m/s)',
          type: 'scatter',
          mode: 'lines',
          line: { color: '#fb923c', width: 2 },
        },
      ],
    };
  }, [sim]);

  return (
    <div className="max-w-[1440px] mx-auto px-5 md:px-8 py-8 md:py-10 space-y-7 animate-rise">
      <SectionHeading
        eyebrow="مختبر نيوتوني تفاعلي مباشر"
        title="مختبر المحاكاة"
        description="اضبط الكتل والمواضع والسرعات الابتدائية وحدود الخطأ وثابت الجذب G. استعرض حركة الجسمين الفورية ثلاثية أو ثنائية الأبعاد مع قراءات فيزيائية حية ومنحنيات حفظ الطاقة والزخم الزاوي."
        actions={
          <>
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportJsonFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="obs-panel inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hover:border-amber-400/50 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Upload className="w-3.5 h-3.5 text-amber-300" />
              <span>استيراد JSON</span>
            </button>
            <button
              type="button"
              onClick={handleSendToCompare}
              className="obs-btn-gold inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <GitCompareArrows className="w-3.5 h-3.5" />
              <span>مقارنة النموذجين</span>
            </button>
            {sim && (
              <>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="obs-panel inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hover:border-sky-400/50 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-sky-400" />
                  <span className="font-mono">CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportJson(sim, `orbitlab_simulation_${selectedPresetId}_${sim.solver}.json`)}
                  className="obs-panel inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hover:border-sky-400/50 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-teal-400" />
                  <span className="font-mono">JSON</span>
                </button>
              </>
            )}
          </>
        }
      />

      {error && <AlertBox message={error} onRetry={errorCanRetry ? () => handleStart() : undefined} />}
      {statusMsg && !error && <SuccessBanner message={statusMsg} />}

      {/* Main 4-Region Laboratory Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Region A: Simulation Configuration */}
        <aside className="xl:col-span-4 obs-card rounded-2xl p-5 space-y-5">
          <div className="space-y-2">
            <label htmlFor="preset-select" className="block text-xs font-semibold text-slate-100">
              مكتبة الأنظمة المرجعية ({presets.length || 8})
            </label>
            <select
              id="preset-select"
              value={selectedPresetId}
              onChange={(e) => {
                if (e.target.value !== 'custom') loadPreset(e.target.value, solver, true);
              }}
              className="obs-input w-full h-10 rounded-xl px-3 text-xs text-slate-100 cursor-pointer"
            >
              {selectedPresetId === 'custom' && <option value="custom">إعداد مخصص</option>}
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {PRESET_AR[p.id]?.name ?? p.name}
                </option>
              ))}
            </select>
            {activePresetInfo && (
              <p className="text-[11.5px] text-slate-400 leading-relaxed">{activePresetInfo}</p>
            )}
          </div>

          <form onSubmit={handleStart} className="space-y-4 border-t border-white/[0.08] pt-4">
            {/* Mass Parameters */}
            <div>
              <div className="text-[11.5px] font-semibold text-sky-400 mb-2">
                ١. معاملات الكتلة <span className="font-mono text-slate-400">(kg)</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    الكتلة الأولى <span className="font-mono">(m₁)</span>
                  </label>
                  <input
                    dir="ltr"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    spellCheck={false}
                    value={form.m1}
                    onChange={(e) => updateField('m1', e.target.value)}
                    className="obs-input w-full h-9 rounded-lg px-2.5 font-mono tabular-nums text-xs text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    الكتلة الثانية <span className="font-mono">(m₂)</span>
                  </label>
                  <input
                    dir="ltr"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    spellCheck={false}
                    value={form.m2}
                    onChange={(e) => updateField('m2', e.target.value)}
                    className="obs-input w-full h-9 rounded-lg px-2.5 font-mono tabular-nums text-xs text-slate-100"
                  />
                </div>
              </div>
            </div>

            {/* Initial Positions */}
            <div>
              <div className="text-[11.5px] font-semibold text-sky-400 mb-2">
                ٢. المواضع الابتدائية <span className="font-mono text-slate-400">(m)</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    ['r1x', 'الجسم ١ — محور X (r₁x)'],
                    ['r1y', 'الجسم ١ — محور Y (r₁y)'],
                    ['r2x', 'الجسم ٢ — محور X (r₂x)'],
                    ['r2y', 'الجسم ٢ — محور Y (r₂y)'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key}>
                    <label className="block text-[11px] text-slate-400 mb-1">{label}</label>
                    <input
                      dir="ltr"
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      spellCheck={false}
                      value={form[key]}
                      onChange={(e) => updateField(key, e.target.value)}
                      className="obs-input w-full h-9 rounded-lg px-2.5 font-mono tabular-nums text-xs text-slate-100"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Initial Velocities */}
            <div>
              <div className="text-[11.5px] font-semibold text-sky-400 mb-2">
                ٣. السرعات الابتدائية <span className="font-mono text-slate-400">(m/s)</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    ['v1x', 'الجسم ١ — Vx'],
                    ['v1y', 'الجسم ١ — Vy'],
                    ['v2x', 'الجسم ٢ — Vx'],
                    ['v2y', 'الجسم ٢ — Vy'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key}>
                    <label className="block text-[11px] text-slate-400 mb-1">{label}</label>
                    <input
                      dir="ltr"
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      spellCheck={false}
                      value={form[key]}
                      onChange={(e) => updateField(key, e.target.value)}
                      className="obs-input w-full h-9 rounded-lg px-2.5 font-mono tabular-nums text-xs text-slate-100"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Solver & Time Settings */}
            <div>
              <div className="text-[11.5px] font-semibold text-sky-400 mb-2">
                ٤. إعدادات المحاكاة والمكامل العددي
              </div>
              <div className="space-y-2.5">
                <select
                  value={solver}
                  onChange={(e) => {
                    setSolver(e.target.value as SolverId);
                    if (error) {
                      setError(null);
                      setErrorCanRetry(false);
                    }
                  }}
                  className="obs-input w-full h-9 rounded-lg px-2.5 text-xs text-slate-100 cursor-pointer"
                >
                  {SOLVER_ORDER_IDS.map((id) => (
                    <option key={id} value={id}>
                      {SOLVER_META[id].name} ({SOLVER_META[id].order})
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      الزمن الكلي <span className="font-mono">(s)</span>
                    </label>
                    <input
                      dir="ltr"
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      spellCheck={false}
                      value={form.totalTime}
                      onChange={(e) => updateField('totalTime', e.target.value)}
                      className="obs-input w-full h-9 rounded-lg px-2.5 font-mono tabular-nums text-xs text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      خطوة الزمن <span className="font-mono">Δt (s)</span>
                    </label>
                    <input
                      dir="ltr"
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      spellCheck={false}
                      value={form.dt}
                      onChange={(e) => updateField('dt', e.target.value)}
                      className="obs-input w-full h-9 rounded-lg px-2.5 font-mono tabular-nums text-xs text-slate-100"
                    />
                  </div>
                </div>
                {solver === 'dop853' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        الدقة النسبية <span className="font-mono">(rtol)</span>
                      </label>
                      <input
                        dir="ltr"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        spellCheck={false}
                        value={form.rtol}
                        onChange={(e) => updateField('rtol', e.target.value)}
                        className="obs-input w-full h-9 rounded-lg px-2.5 font-mono tabular-nums text-xs text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        الدقة المطلقة <span className="font-mono">(atol)</span>
                      </label>
                      <input
                        dir="ltr"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        spellCheck={false}
                        value={form.atol}
                        onChange={(e) => updateField('atol', e.target.value)}
                        className="obs-input w-full h-9 rounded-lg px-2.5 font-mono tabular-nums text-xs text-slate-100"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Physics Settings */}
            <div>
              <div className="text-[11.5px] font-semibold text-sky-400 mb-2">
                ٥. إعدادات الفيزياء <span className="font-mono text-slate-400">(SI · 2D Planar)</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    ثابت الجذب <span className="font-mono">G (SI)</span>
                  </label>
                  <input
                    dir="ltr"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    spellCheck={false}
                    value={form.G}
                    onChange={(e) => updateField('G', e.target.value)}
                    className="obs-input w-full h-9 rounded-lg px-2.5 font-mono tabular-nums text-xs text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    نصف قطر التصادم <span className="font-mono">(m)</span>
                  </label>
                  <input
                    dir="ltr"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    spellCheck={false}
                    value={form.collisionRadius}
                    onChange={(e) => updateField('collisionRadius', e.target.value)}
                    placeholder="0 (معطّل)"
                    className="obs-input w-full h-9 rounded-lg px-2.5 font-mono tabular-nums text-xs text-slate-100"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="obs-btn-primary w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl font-bold text-xs cursor-pointer disabled:opacity-60"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{loading ? 'جارٍ التكامل العددي...' : 'تشغيل المحاكاة'}</span>
            </button>
          </form>
        </aside>

        {/* Right Column: Regions B, C, D */}
        <div className="xl:col-span-8 space-y-5">
          {/* Region B: Simulation Visualization */}
          <div className="obs-card rounded-2xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-white/[0.08] bg-[#070d18]">
              <div className="flex flex-wrap items-center gap-3.5 text-[11.5px]">
                <span className="inline-flex items-center gap-1.5 text-amber-300">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  الجسم ١
                </span>
                <span className="inline-flex items-center gap-1.5 text-sky-300">
                  <span className="w-2 h-2 rounded-full bg-sky-400" />
                  الجسم ٢
                </span>
                <span className="inline-flex items-center gap-1.5 text-teal-300">
                  <span className="w-2 h-2 rounded-full bg-teal-400" />
                  مركز الكتلة
                </span>
                {showReducedGhost && (
                  <span className="inline-flex items-center gap-1.5 text-violet-300">
                    <span className="w-2 h-2 rounded-full bg-violet-400" />
                    الكتلة المختزلة μ
                  </span>
                )}
              </div>

              <div className="inline-flex rounded-lg border border-white/[0.1] overflow-hidden bg-[#05080f]">
                <button
                  type="button"
                  onClick={() => setViewMode('3d')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
                    viewMode === '3d' ? 'bg-sky-400/20 text-sky-200' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Box className="w-3.5 h-3.5" />
                  <span>عرض ثلاثي الأبعاد</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('2d')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
                    viewMode === '2d' ? 'bg-sky-400/20 text-sky-200' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <ChartIcon className="w-3.5 h-3.5" />
                  <span>مخطط ثنائي الأبعاد</span>
                </button>
              </div>
            </div>

            {viewMode === '3d' ? (
              <div className="relative h-[430px] md:h-[470px] bg-[#05080f]">
                <OrbitScene
                  series={sim?.series ?? null}
                  reducedRelative={sim?.reducedModel?.relative ?? null}
                  progress={progress}
                  massRatio={massRatio}
                  showTrajectories={showTrajectories}
                  showVelocityVectors={showVectors}
                  showForceVectors={showVectors}
                  showDistanceLine={showDistanceLine}
                  showReducedGhost={showReducedGhost}
                  showGrid={showGrid}
                  cameraPreset={cameraPreset}
                  onWebGLError={() => setViewMode('2d')}
                />
                {showCoordinates && live && (
                  <div
                    dir="ltr"
                    className="absolute bottom-3 left-3 bg-[#05080f]/92 border border-white/[0.12] rounded-lg px-3 py-2 font-mono text-[10.5px] tabular-nums space-y-0.5 pointer-events-none"
                  >
                    <div className="text-amber-300">
                      r₁: ({formatSci(live.r1[0], 2)}, {formatSci(live.r1[1], 2)}) m
                    </div>
                    <div className="text-sky-300">
                      r₂: ({formatSci(live.r2[0], 2)}, {formatSci(live.r2[1], 2)}) m
                    </div>
                    <div className="text-teal-300">
                      R_com: ({formatSci(live.com[0], 2)}, {formatSci(live.com[1], 2)}) m
                    </div>
                  </div>
                )}
                {!sim && (
                  <div className="absolute inset-0 flex items-center justify-center bg-[#05080f]/82 text-sm text-slate-400 px-6 text-center">
                    اضبط المعاملات ثم اضغط «تشغيل المحاكاة» لحساب المسارات الفيزيائية.
                  </div>
                )}
              </div>
            ) : sim && staticCharts ? (
              <div className="p-2 bg-[#05080f]">
                <PlotlyChart
                  height={440}
                  equalAspect
                  xTitle="x (m)"
                  yTitle="y (m)"
                  exportName={`orbitlab_2d_trajectory_${selectedPresetId}`}
                  traces={[
                    {
                      x: staticCharts.r1x,
                      y: staticCharts.r1y,
                      name: 'مسار الجسم ١ (r₁)',
                      type: 'scatter',
                      mode: 'lines',
                      line: { color: PHYSICS_COLORS.body1, width: 2 },
                    },
                    {
                      x: staticCharts.r2x,
                      y: staticCharts.r2y,
                      name: 'مسار الجسم ٢ (r₂)',
                      type: 'scatter',
                      mode: 'lines',
                      line: { color: PHYSICS_COLORS.body2, width: 2 },
                    },
                    {
                      x: [live?.r1[0] ?? 0],
                      y: [live?.r1[1] ?? 0],
                      name: 'الجسم ١ (الحالي)',
                      type: 'scatter',
                      mode: 'markers',
                      marker: { color: PHYSICS_COLORS.body1, size: 11 },
                    },
                    {
                      x: [live?.r2[0] ?? 0],
                      y: [live?.r2[1] ?? 0],
                      name: 'الجسم ٢ (الحالي)',
                      type: 'scatter',
                      mode: 'markers',
                      marker: { color: PHYSICS_COLORS.body2, size: 9 },
                    },
                    {
                      x: [live?.com[0] ?? 0],
                      y: [live?.com[1] ?? 0],
                      name: 'مركز الكتلة (R)',
                      type: 'scatter',
                      mode: 'markers',
                      marker: { color: PHYSICS_COLORS.com, size: 9, symbol: 'cross' },
                    },
                  ]}
                />
              </div>
            ) : (
              <div className="h-[430px] flex items-center justify-center text-sm text-slate-400 bg-[#05080f]">
                لا توجد بيانات محاكاة نشطة حالياً.
              </div>
            )}

            {/* Region C: Simulation Controls */}
            <div className="border-t border-white/[0.08] bg-[#070d18] px-4 py-3.5 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleStart()}
                  disabled={loading}
                  className="obs-btn-primary px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  تشغيل
                </button>
                <button
                  type="button"
                  onClick={() => setPlaying(false)}
                  disabled={!sim || !playing}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-white/[0.12] hover:border-white/[0.28] text-xs text-slate-200 cursor-pointer disabled:opacity-40 transition-colors"
                >
                  <Pause className="w-3 h-3" />
                  <span>إيقاف مؤقت</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPlaying(true)}
                  disabled={!sim || playing}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-white/[0.12] hover:border-white/[0.28] text-xs text-slate-200 cursor-pointer disabled:opacity-40 transition-colors"
                >
                  <Play className="w-3 h-3" />
                  <span>استئناف</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-3 py-1.5 rounded-lg border border-white/[0.12] hover:border-white/[0.28] text-xs text-slate-200 cursor-pointer transition-colors"
                >
                  إعادة تعيين
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  disabled={!sim}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-white/[0.12] hover:border-white/[0.28] text-xs text-slate-200 cursor-pointer disabled:opacity-40 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>إعادة تشغيل</span>
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={!sim}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-500/30 hover:bg-rose-500/15 text-xs text-rose-200 cursor-pointer disabled:opacity-40 transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>مسح</span>
                </button>

                <div dir="ltr" className="flex-1 min-w-[140px] flex items-center gap-2.5">
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.001}
                    value={progress}
                    onChange={(e) => {
                      setPlaying(false);
                      setProgress(Number(e.target.value));
                    }}
                    aria-label="شريط تقدم زمن المحاكاة"
                    className="lab-slider flex-1"
                  />
                  <span className="font-mono text-[11px] tabular-nums text-slate-300 w-9 text-right">
                    {(progress * 100).toFixed(0)}%
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-white/[0.06]">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { label: 'المسارات', active: showTrajectories, toggle: () => setShowTrajectories((v) => !v) },
                    { label: 'المتجهات', active: showVectors, toggle: () => setShowVectors((v) => !v) },
                    { label: 'المسافة', active: showDistanceLine, toggle: () => setShowDistanceLine((v) => !v) },
                    { label: 'الإحداثيات', active: showCoordinates, toggle: () => setShowCoordinates((v) => !v) },
                    { label: 'نموذج μ', active: showReducedGhost, toggle: () => setShowReducedGhost((v) => !v) },
                    { label: 'الشبكة', active: showGrid, toggle: () => setShowGrid((v) => !v) },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.toggle}
                      className={`px-2.5 py-1 rounded-md text-[11px] border cursor-pointer transition-colors ${
                        item.active
                          ? 'bg-sky-400/15 border-sky-400/45 text-sky-200'
                          : 'bg-white/[0.02] border-white/[0.08] text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {viewMode === '3d' && (
                    <div className="inline-flex rounded-lg border border-white/[0.1] overflow-hidden bg-[#05080f]">
                      {(['perspective', 'top', 'side'] as CameraPreset[]).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setCameraPreset(p)}
                          className={`px-2.5 py-1 text-[10.5px] cursor-pointer transition-colors ${
                            cameraPreset === p ? 'bg-sky-400/20 text-sky-200' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {CAMERA_LABEL_AR[p]}
                        </button>
                      ))}
                    </div>
                  )}

                  <div dir="ltr" className="inline-flex rounded-lg border border-white/[0.1] overflow-hidden bg-[#05080f]">
                    {SPEEDS.map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => setSpeed(sp)}
                        className={`px-2 py-1 font-mono text-[10.5px] cursor-pointer transition-colors ${
                          speed === sp ? 'bg-white/[0.14] text-sky-300 font-semibold' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {sp}×
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Region D: Live Physics Data (All 9 Required Quantities) */}
          {live && sim && (
            <div className="space-y-3">
              {sim.collision?.occurred && (
                <div className="obs-panel rounded-xl px-4 py-3 border border-amber-400/40 bg-amber-500/10 text-xs text-amber-100 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <div className="leading-relaxed">
                    <strong className="text-amber-200">تم رصد تصادم سطحي وإيقاف التكامل بدقة:</strong> تلامس الجسمان عند
                    اللحظة{' '}
                    <span dir="ltr" className="font-mono text-white tabular-nums">
                      t = {formatSci(sim.collision.impactTime, 5)} s
                    </span>{' '}
                    على مسافة{' '}
                    <span dir="ltr" className="font-mono text-white tabular-nums">
                      r = {formatSci(sim.collision.impactSeparation, 5)} m
                    </span>{' '}
                    (نصف قطر التصادم:{' '}
                    <span dir="ltr" className="font-mono text-amber-200 tabular-nums">
                      {formatSci(sim.collision.radius, 4)} m
                    </span>
                    ).
                  </div>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-100">البيانات الفيزيائية الحية (SI)</h2>
                <span className="text-[11px] text-slate-400">
                  {hasStarted ? (playing ? 'قيد التشغيل' : 'متوقف مؤقتاً') : 'جاهز'} ·{' '}
                  {SOLVER_META[sim.solver].name} · التصنيف:{' '}
                  <span className="text-sky-300">
                    {ORBIT_CLASS_AR[sim.elementsInitial.classification] ?? sim.elementsInitial.classification}
                  </span>
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <MetricItem label="زمن المحاكاة (t)" value={formatDuration(live.t)} hint={`${formatSci(live.t, 3)} s`} />
                <MetricItem label="المسافة الفاصلة (r)" value={formatSci(live.sep, 4)} unit="m" accent="violet" />
                <MetricItem label="السرعة النسبية (v)" value={formatSci(live.vRel, 4)} unit="m/s" accent="cyan" />
                <MetricItem label="قوة الجاذبية (F)" value={formatSci(live.force, 4)} unit="N" accent="rose" />
                <MetricItem
                  label="موضع الجسم الأول (r₁)"
                  value={`${formatSci(live.r1[0], 2)}, ${formatSci(live.r1[1], 2)}`}
                  unit="m"
                  accent="amber"
                />
                <MetricItem
                  label="موضع الجسم الثاني (r₂)"
                  value={`${formatSci(live.r2[0], 2)}, ${formatSci(live.r2[1], 2)}`}
                  unit="m"
                  accent="cyan"
                />
                <MetricItem
                  label="مركز الكتلة (R)"
                  value={`${formatSci(live.com[0], 2)}, ${formatSci(live.com[1], 2)}`}
                  unit="m"
                  accent="emerald"
                />
                <MetricItem
                  label="الطاقة الميكانيكية (E)"
                  value={formatSci(live.energy, 4)}
                  unit="J"
                  hint={`الانحراف: ${formatSci(sim.energyDrift, 2)}`}
                  accent="amber"
                />
                <MetricItem
                  label="الزخم الزاوي (Lz)"
                  value={formatSci(live.angularMomentum, 4)}
                  unit="kg m²/s"
                  hint={`الانحراف: ${formatSci(sim.angularMomentumDrift, 2)}`}
                  accent="emerald"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Below-the-Fold Scientific Charts (Interactive Plotly) */}
      {sim && (
        <section className="pt-6 space-y-5 border-t border-white/[0.08]">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-sky-400 mb-1">مخططات التشخيص وحفظ الثوابت</p>
              <h2 className="text-xl font-bold text-slate-50">
                المسار المحسوب والسلاسل الزمنية للثوابت الفيزيائية
              </h2>
            </div>
            <div dir="ltr" className="font-mono text-xs text-slate-400 tabular-nums flex flex-wrap gap-x-3 gap-y-1">
              <span>μ = {formatSci(sim.reducedMass, 4)} kg</span>
              <span>
                e = {sim.elementsInitial.eccentricity !== null ? sim.elementsInitial.eccentricity.toFixed(5) : '—'}
              </span>
              <span>ΔP/P = {formatSci(sim.linearMomentumDrift ?? null, 2)}</span>
              <span>ΔCOM = {formatSci(sim.comDrift ?? null, 2)}</span>
              <span>steps = {sim.steps}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {staticCharts && (
              <>
                <PlotlyChart
                  title="المسار المداري (الإطار القصوري)"
                  subtitle="موضع الجسم الأول r₁، والجسم الثاني r₂، ومركز الكتلة R"
                  xTitle="x (m)"
                  yTitle="y (m)"
                  equalAspect
                  exportName={`orbitlab_orbital_${selectedPresetId}`}
                  traces={staticCharts.orbitalTraces}
                />
                <PlotlyChart
                  title="المسار النسبي (r = r₁ − r₂)"
                  subtitle="الحركة المكافئة لجسم واحد متمركزة عند الجسم الثاني"
                  xTitle="r_x (m)"
                  yTitle="r_y (m)"
                  equalAspect
                  exportName={`orbitlab_relative_${selectedPresetId}`}
                  traces={staticCharts.relativeTraces}
                />
                <PlotlyChart
                  title="الطاقة الميكانيكية مقابل الزمن E(t)"
                  subtitle="E(t) = K + U = ½m₁v₁² + ½m₂v₂² − Gm₁m₂/r"
                  xTitle="Time t (s)"
                  yTitle="Energy (J)"
                  exportName={`orbitlab_energy_${selectedPresetId}`}
                  traces={staticCharts.energyTraces}
                />
                <PlotlyChart
                  title="الزخم الزاوي مقابل الزمن Lz(t)"
                  subtitle="L_z(t) = m₁(x₁v₁y − y₁v₁x) + m₂(x₂v₂y − y₂v₂x)"
                  xTitle="Time t (s)"
                  yTitle="L_z (kg·m²/s)"
                  exportName={`orbitlab_momentum_${selectedPresetId}`}
                  traces={staticCharts.angularMomentumTraces}
                />
                {staticCharts.linearMomentumTraces && (
                  <PlotlyChart
                    title="مقدار الزخم الخطي الكلي |P(t)|"
                    subtitle="P(t) = m₁v₁ + m₂v₂ (كمية محفوظة في النظام المعزول)"
                    xTitle="Time t (s)"
                    yTitle="|P| (kg·m/s)"
                    exportName={`orbitlab_linear_momentum_${selectedPresetId}`}
                    traces={staticCharts.linearMomentumTraces}
                  />
                )}
                <PlotlyChart
                  title="المسافة الفاصلة مقابل الزمن r(t)"
                  subtitle="تتبع تغير البُعد الفاصل ‖r₁ − r₂‖ عبر الزمن"
                  xTitle="Time t (s)"
                  yTitle="Separation r (m)"
                  exportName={`orbitlab_separation_${selectedPresetId}`}
                  traces={staticCharts.separationTraces}
                />
                <PlotlyChart
                  title="السرعة النسبية مقابل الزمن v(t)"
                  subtitle="‖v₁(t) − v₂(t)‖ — تبلغ ذروتها عند الحضيض وتنخفض عند الأوج"
                  xTitle="Time t (s)"
                  yTitle="Relative Speed v (m/s)"
                  exportName={`orbitlab_speed_${selectedPresetId}`}
                  traces={staticCharts.speedTraces}
                />
              </>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
