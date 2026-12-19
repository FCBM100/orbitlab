import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Play, Pause, RotateCcw, Download, Box, LineChart as ChartIcon } from 'lucide-react';
import { OrbitScene, type CameraPreset } from '../three/OrbitScene';
import { PlotlyChart } from '../components/PlotlyChart';
import { AlertBox, LoadingState, MetricItem, SectionHeading } from '../components/UiPrimitives';
import { fetchPresets, isAbortError, runCustomComparison, runPresetComparison } from '../lib/api';
import { exportCsv, exportJson } from '../lib/export';
import { PHYSICS_COLORS, PRESET_AR, SOLVER_META, SOLVER_ORDER_IDS } from '../lib/metadata';
import { formatSci, isVec2 } from '../lib/utils';
import type { CompareResult, Preset, SimulationRequestPayload, SolverId } from '../types';

interface NavState {
  presetId?: string;
  solver?: SolverId;
  customPayload?: SimulationRequestPayload;
}

const CAMERA_LABEL_AR: Record<CameraPreset, string> = {
  perspective: 'منظور',
  top: 'علوي',
  side: 'جانبي',
};

export default function ModelComparison() {
  const location = useLocation();
  const navState = (location.state ?? null) as NavState | null;

  const [presets, setPresets] = useState<Preset[]>([]);
  const [presetId, setPresetId] = useState(navState?.presetId ?? 'earth-moon');
  const [solver, setSolver] = useState<SolverId>(navState?.solver ?? navState?.customPayload?.solver ?? 'rk4');
  const [customActive, setCustomActive] = useState<SimulationRequestPayload | null>(navState?.customPayload ?? null);
  const [data, setData] = useState<CompareResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('perspective');
  const [playing, setPlaying] = useState(true);
  const [progress, setProgress] = useState(0);
  const reqIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const runPreset = useCallback(async (pid: string, s: SolverId) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const id = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    setCustomActive(null);
    try {
      const res = await runPresetComparison(pid, { solver: s }, ctrl.signal);
      if (id !== reqIdRef.current) return;
      setData(res);
      setProgress(0);
      setPlaying(true);
    } catch (err) {
      if (id !== reqIdRef.current || isAbortError(err)) return;
      setError((err as Error).message);
    } finally {
      if (id === reqIdRef.current) setLoading(false);
    }
  }, []);

  const runCustom = useCallback(async (payload: SimulationRequestPayload) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const id = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await runCustomComparison(payload, ctrl.signal);
      if (id !== reqIdRef.current) return;
      setData(res);
      setProgress(0);
      setPlaying(true);
    } catch (err) {
      if (id !== reqIdRef.current || isAbortError(err)) return;
      setError((err as Error).message);
    } finally {
      if (id === reqIdRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    fetchPresets(ctrl.signal).then(setPresets).catch(() => {});
    if (navState?.customPayload) {
      runCustom(navState.customPayload);
    } else {
      runPreset(navState?.presetId ?? 'earth-moon', navState?.solver ?? 'rk4');
    }
    return () => {
      ctrl.abort();
      reqIdRef.current++;
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!playing || !data) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setProgress((prev) => (prev + dt * 0.08) % 1);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, data]);

  const handleExportCsv = () => {
    if (!data) return;
    exportCsv(
      ['t_s', 'orig_rel_x_m', 'orig_rel_y_m', 'reduced_rel_x_m', 'reduced_rel_y_m', 'delta_r_m', 'delta_v_ms'],
      data.series.time.map((t, i) => [
        t,
        data.series.originalRelative[i]?.[0],
        data.series.originalRelative[i]?.[1],
        data.series.reducedRelative[i]?.[0],
        data.series.reducedRelative[i]?.[1],
        data.series.positionDifference[i],
        data.series.velocityDifference[i],
      ]),
      `orbitlab_comparison_${customActive ? 'custom' : presetId}_${solver}.csv`,
    );
  };

  return (
    <div className="max-w-[1440px] mx-auto px-5 md:px-8 py-10 md:py-12 space-y-7 animate-rise">
      <SectionHeading
        eyebrow="التحقق من التكافؤ التحليلي"
        title="مقارنة النموذجين"
        description="يقارن الحركة النسبية الكاملة للجسمين r = r₁ − r₂ مباشرةً مقابل نموذج الكتلة المختزلة المكافئ μr̈ = −(Gm₁m₂/r³)r بعد استيفاء المسارين على شبكة زمنية موحدة."
        actions={
          data && (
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
                onClick={() => exportJson(data, `orbitlab_comparison_${customActive ? 'custom' : presetId}_${solver}.json`)}
                className="obs-panel inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hover:border-sky-400/50 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-teal-400" />
                <span className="font-mono">JSON</span>
              </button>
            </>
          )
        }
      />

      <div className="obs-card rounded-2xl p-4 md:p-5 flex flex-wrap items-end gap-4">
        <div className="flex-1 min-w-[220px]">
          <label htmlFor="cmp-preset" className="block text-xs font-medium text-slate-300 mb-1.5">
            النظام الفيزيائي
          </label>
          <select
            id="cmp-preset"
            value={customActive ? '__custom__' : presetId}
            onChange={(e) => {
              if (e.target.value !== '__custom__') {
                setPresetId(e.target.value);
                runPreset(e.target.value, solver);
              }
            }}
            className="obs-input w-full h-10 rounded-xl px-3 text-xs md:text-sm text-slate-100 cursor-pointer"
          >
            {customActive && <option value="__custom__">نظام مخصص مُرسَل من مختبر المحاكاة</option>}
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                {PRESET_AR[p.id]?.name ?? p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 min-w-[220px]">
          <label htmlFor="cmp-solver" className="block text-xs font-medium text-slate-300 mb-1.5">
            المكامل العددي
          </label>
          <select
            id="cmp-solver"
            value={solver}
            onChange={(e) => {
              const s = e.target.value as SolverId;
              setSolver(s);
              if (customActive) {
                const updated = { ...customActive, solver: s };
                setCustomActive(updated);
                runCustom(updated);
              } else {
                runPreset(presetId, s);
              }
            }}
            className="obs-input w-full h-10 rounded-xl px-3 text-xs md:text-sm text-slate-100 cursor-pointer"
          >
            {SOLVER_ORDER_IDS.map((id) => (
              <option key={id} value={id}>
                {SOLVER_META[id].name} ({SOLVER_META[id].order})
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => (customActive ? runCustom(customActive) : runPreset(presetId, solver))}
          disabled={loading}
          className="obs-btn-primary h-10 px-6 rounded-xl font-bold text-xs md:text-sm cursor-pointer whitespace-nowrap disabled:opacity-60"
        >
          {loading ? 'جارٍ المقارنة...' : 'مقارنة النموذجين'}
        </button>
      </div>

      {error && (
        <AlertBox
          message={error}
          onRetry={() => (customActive ? runCustom(customActive) : runPreset(presetId, solver))}
        />
      )}
      {loading && !data && (
        <LoadingState label="جارٍ تكامل النموذجين واستيفائهما على الشبكة الزمنية الموحدة..." />
      )}

      {data && (
        <>
          <div className="obs-card rounded-2xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-white/[0.08] bg-[#070d18]">
              <div className="flex flex-wrap items-center gap-4 text-[11.5px]">
                <span className="inline-flex items-center gap-1.5 text-sky-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-400" />
                  المسار النسبي الأصلي (<span dir="ltr" className="font-mono">r₁ − r₂</span>)
                </span>
                <span className="inline-flex items-center gap-1.5 text-violet-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-violet-400" />
                  نموذج الكتلة المختزلة (<span dir="ltr" className="font-mono">μ</span>)
                </span>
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
                  <span>تراكب ثلاثي الأبعاد</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('2d')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
                    viewMode === '2d' ? 'bg-sky-400/20 text-sky-200' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <ChartIcon className="w-3.5 h-3.5" />
                  <span>مقارنة ثنائية الأبعاد</span>
                </button>
              </div>
            </div>

            {viewMode === '3d' ? (
              <div className="relative h-[400px] md:h-[440px] bg-[#05080f]">
                <OrbitScene
                  compareMode={{
                    originalRelative: data.series.originalRelative,
                    reducedRelative: data.series.reducedRelative,
                  }}
                  progress={progress}
                  showTrajectories
                  showGrid
                  cameraPreset={cameraPreset}
                />
              </div>
            ) : (
              <div className="p-2 bg-[#05080f]">
                <PlotlyChart
                  height={400}
                  equalAspect
                  xTitle="r_x (m)"
                  yTitle="r_y (m)"
                  exportName={`orbitlab_reduced_comparison_${presetId}_${solver}`}
                  traces={[
                    {
                      x: data.series.originalRelative.filter(isVec2).map((p) => p[0]),
                      y: data.series.originalRelative.filter(isVec2).map((p) => p[1]),
                      name: 'الجسمين النسبي (r₁ − r₂)',
                      type: 'scatter',
                      mode: 'lines',
                      line: { color: PHYSICS_COLORS.body2, width: 3 },
                    },
                    {
                      x: data.series.reducedRelative.filter(isVec2).map((p) => p[0]),
                      y: data.series.reducedRelative.filter(isVec2).map((p) => p[1]),
                      name: 'الكتلة المختزلة (μ)',
                      type: 'scatter',
                      mode: 'lines',
                      line: { color: PHYSICS_COLORS.reduced, width: 1.8, dash: 'dash' },
                    },
                  ]}
                />
              </div>
            )}

            <div className="border-t border-white/[0.08] bg-[#070d18] px-4 py-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setPlaying((v) => !v)}
                aria-label={playing ? 'إيقاف مؤقت' : 'تشغيل'}
                className="obs-btn-primary w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
              >
                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setProgress(0);
                  setPlaying(true);
                }}
                aria-label="إعادة التشغيل"
                className="w-8 h-8 rounded-lg border border-white/[0.12] hover:border-white/[0.28] text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <div dir="ltr" className="flex-1 min-w-[160px] flex items-center gap-2.5">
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
                  aria-label="شريط زمن مقارنة النموذجين"
                  className="lab-slider flex-1"
                />
                <span className="font-mono text-[11px] tabular-nums text-slate-300 w-9 text-right">
                  {(progress * 100).toFixed(0)}%
                </span>
              </div>
              {viewMode === '3d' && (
                <div className="inline-flex rounded-lg border border-white/[0.1] overflow-hidden bg-[#05080f]">
                  {(['perspective', 'top', 'side'] as CameraPreset[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setCameraPreset(p)}
                      className={`px-2.5 py-1 text-[11px] cursor-pointer transition-colors ${
                        cameraPreset === p ? 'bg-sky-400/20 text-sky-200' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {CAMERA_LABEL_AR[p]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <MetricItem
              label="أقصى فرق موقع (Δr_max)"
              value={formatSci(data.statistics.maxPositionDifference, 3)}
              unit="m"
              accent="amber"
            />
            <MetricItem
              label="متوسط فرق الموقع"
              value={formatSci(data.statistics.meanPositionDifference, 3)}
              unit="m"
              accent="cyan"
            />
            <MetricItem
              label="الفرق النهائي في الموقع"
              value={formatSci(data.statistics.finalPositionDifference, 3)}
              unit="m"
            />
            <MetricItem
              label="الفرق النسبي في الموقع"
              value={formatSci(data.statistics.relativePositionDifference, 2)}
              accent="emerald"
            />
            <MetricItem
              label="أقصى فرق سرعة (Δv_max)"
              value={formatSci(data.statistics.maxVelocityDifference, 3)}
              unit="m/s"
              accent="violet"
            />
            <MetricItem label="انحراف طاقة الجسمين" value={formatSci(data.twoBody.energyDrift, 2)} />
            <MetricItem label="انحراف طاقة الكتلة المختزلة" value={formatSci(data.reducedMassModel.energyDrift, 2)} />
            <MetricItem label="الكتلة المختزلة (μ)" value={formatSci(data.reducedMass, 3)} unit="kg" accent="violet" />
          </div>

          <div className="obs-panel rounded-xl px-5 py-3.5 text-xs md:text-[13px] text-slate-300 leading-relaxed border-r-2 border-r-sky-400">
            <strong className="text-sky-300 font-semibold">ملاحظة فيزيائية:</strong> وجود بقايا عددية صغيرة جداً في{' '}
            <span dir="ltr" className="font-mono text-slate-100">
              Δr(t)
            </span>{' '}
            و{' '}
            <span dir="ltr" className="font-mono text-slate-100">
              Δv(t)
            </span>{' '}
            لا يعني اختلافاً فيزيائياً بين النموذجين؛ فكلاهما يُكامل القانون النيوتوني نفسه تماماً، وتنجم هذه الفروق
            الطفيفة عن التقريب العددي للفاصلة العائمة وخطوة التقطيع فقط.
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <PlotlyChart
              title="خطأ الموقع Δr(t)"
              subtitle="‖r_original(t) − r_reduced(t)‖ على الشبكة الزمنية الموحدة"
              xTitle="Time t (s)"
              yTitle="Position Error Δr (m)"
              exportName={`orbitlab_delta_r_${presetId}_${solver}`}
              traces={[
                {
                  x: data.series.time,
                  y: data.series.positionDifference,
                  name: 'Δr(t)',
                  type: 'scatter',
                  mode: 'lines',
                  line: { color: '#f5b841', width: 2 },
                },
              ]}
            />
            <PlotlyChart
              title="خطأ السرعة Δv(t)"
              subtitle="‖v_original(t) − v_reduced(t)‖ على الشبكة الزمنية الموحدة"
              xTitle="Time t (s)"
              yTitle="Velocity Error Δv (m/s)"
              exportName={`orbitlab_delta_v_${presetId}_${solver}`}
              traces={[
                {
                  x: data.series.time,
                  y: data.series.velocityDifference,
                  name: 'Δv(t)',
                  type: 'scatter',
                  mode: 'lines',
                  line: { color: '#38bdf8', width: 2 },
                },
              ]}
            />
          </div>
        </>
      )}
    </div>
  );
}
