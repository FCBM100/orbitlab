import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Play } from 'lucide-react';
import { PlotlyChart } from '../components/PlotlyChart';
import { AlertBox, LoadingState, MetricItem, SectionHeading } from '../components/UiPrimitives';
import { fetchPresets, isAbortError, runExperiment, runPresetSimulation } from '../lib/api';
import { exportCsv } from '../lib/export';
import { ORBIT_CLASS_AR, PRESET_AR, SOLVER_META, SOLVER_ORDER_IDS } from '../lib/metadata';
import { formatDuration, formatSci } from '../lib/utils';
import type { ExperimentResult, Preset, SimulationResult } from '../types';

export default function Analysis() {
  const [presets, setPresets] = useState<Preset[]>([]);
  const [presetId, setPresetId] = useState('elliptical');
  const [results, setResults] = useState<SimulationResult[]>([]);
  const [massRatioExp, setMassRatioExp] = useState<ExperimentResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reqIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const runAnalysis = useCallback(async (pid: string) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const id = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const settled = await Promise.all(
        SOLVER_ORDER_IDS.map((s) => runPresetSimulation(pid, { solver: s }, ctrl.signal)),
      );
      if (id !== reqIdRef.current) return;
      setResults(settled);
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
    runExperiment('reduced-mass-ratio', {}, ctrl.signal).then(setMassRatioExp).catch(() => {});
    runAnalysis('elliptical');
    return () => {
      ctrl.abort();
      reqIdRef.current++;
      abortRef.current?.abort();
    };
  }, [runAnalysis]);

  const refSim = results.find((r) => r.solver === 'rk4') ?? results[0] ?? null;

  const charts = useMemo(() => {
    const names = results.map((r) => SOLVER_META[r.solver].short);
    const colors = results.map((r) => SOLVER_META[r.solver].color);
    return {
      energyDriftTraces: results.length
        ? [
            {
              type: 'bar' as const,
              x: names,
              y: results.map((r) => Math.max(r.energyDrift ?? 1e-16, 1e-16)),
              marker: { color: colors },
              name: 'انحراف الطاقة',
            },
          ]
        : [],
      momentumDriftTraces: results.length
        ? [
            {
              type: 'bar' as const,
              x: names,
              y: results.map((r) => Math.max(r.angularMomentumDrift ?? 1e-16, 1e-16)),
              marker: { color: colors },
              name: 'انحراف Lz',
            },
          ]
        : [],
      refEnergyTraces: refSim
        ? [
            {
              x: refSim.series.time,
              y: refSim.series.energy,
              name: 'E(t)',
              type: 'scatter' as const,
              mode: 'lines' as const,
              line: { color: '#f5b841', width: 2 },
            },
          ]
        : [],
      refMomentumTraces: refSim
        ? [
            {
              x: refSim.series.time,
              y: refSim.series.angularMomentum,
              name: 'L_z(t)',
              type: 'scatter' as const,
              mode: 'lines' as const,
              line: { color: '#2dd4bf', width: 2 },
            },
          ]
        : [],
    };
  }, [results, refSim]);

  const massRatioTraces = useMemo(() => {
    if (!massRatioExp || massRatioExp.series.length < 2) return [];
    return [
      {
        x: massRatioExp.series[0].x,
        y: massRatioExp.series[0].y,
        name: 'μ / M (ذروة 0.25)',
        type: 'scatter' as const,
        mode: 'lines' as const,
        line: { color: '#38bdf8', width: 2.3 },
      },
      {
        x: massRatioExp.series[1].x,
        y: massRatioExp.series[1].y,
        name: 'μ / m₂ (تقترب من 1 عند m₁ ≫ m₂)',
        type: 'scatter' as const,
        mode: 'lines' as const,
        line: { color: '#a78bfa', width: 2.2, dash: 'dash' },
      },
    ];
  }, [massRatioExp]);

  const handleExportCsv = () => {
    if (!results.length) return;
    exportCsv(
      [
        'Solver',
        'Order',
        'Steps',
        'Runtime_ms',
        'Energy_Drift_Rel',
        'Angular_Momentum_Drift_Rel',
        'Linear_Momentum_Drift_Rel',
        'COM_Drift_Rel',
        'Orbit_Class',
      ],
      results.map((r) => [
        SOLVER_META[r.solver].name,
        SOLVER_META[r.solver].order,
        r.steps,
        r.runtimeMs.toFixed(2),
        r.energyDrift,
        r.angularMomentumDrift,
        r.linearMomentumDrift ?? null,
        r.comDrift ?? null,
        r.elementsInitial.classification,
      ]),
      `orbitlab_analysis_${presetId}.csv`,
    );
  };

  return (
    <div className="max-w-[1440px] mx-auto px-5 md:px-8 py-10 md:py-12 space-y-8 animate-rise">
      <SectionHeading
        eyebrow="تشخيص الحفظ وأداء المكاملات العددية"
        title="لوحة التحليل"
        description={`ملخص علمي موحّد يجمع حفظ الطاقة والزخم الزاوي والخطي، وأداء طرق التكامل العددية (${SOLVER_ORDER_IDS.length})، وتحليل نسبة الكتل، والعناصر المدارية المحسوبة.`}
        actions={
          results.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="obs-panel inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hover:border-sky-400/50 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-sky-400" />
              <span>تصدير الملخص CSV</span>
            </button>
          )
        }
      />

      <div className="obs-card rounded-2xl p-4 md:p-5 flex flex-wrap items-end gap-4">
        <div className="flex-1 min-w-[240px]">
          <label htmlFor="analysis-preset" className="block text-xs font-medium text-slate-300 mb-1.5">
            النظام المرجعي للتحليل متعدد المكاملات
          </label>
          <select
            id="analysis-preset"
            value={presetId}
            onChange={(e) => {
              setPresetId(e.target.value);
              runAnalysis(e.target.value);
            }}
            className="obs-input w-full h-10 rounded-xl px-3 text-xs md:text-sm text-slate-100 cursor-pointer"
          >
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                {PRESET_AR[p.id]?.name ?? p.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => runAnalysis(presetId)}
          disabled={loading}
          className="obs-btn-primary h-10 px-6 inline-flex items-center gap-2 rounded-xl text-xs md:text-sm font-bold cursor-pointer whitespace-nowrap disabled:opacity-60"
        >
          <Play className="w-3.5 h-3.5" />
          <span>{loading ? 'جارٍ القياس...' : `تشغيل جميع المكاملات (${SOLVER_ORDER_IDS.length})`}</span>
        </button>
      </div>

      {error && <AlertBox message={error} onRetry={() => runAnalysis(presetId)} />}
      {loading && !results.length && (
        <LoadingState label="جارٍ تشغيل جميع المكاملات العددية ومقارنة ثوابت الحفظ..." />
      )}

      {refSim && (
        <>
          <section className="space-y-3.5">
            <h2 className="text-base font-bold text-slate-100">العناصر المدارية المحسوبة (SI)</h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <MetricItem
                label="تصنيف المدار"
                value={
                  ORBIT_CLASS_AR[refSim.elementsInitial.classification] ??
                  refSim.elementsInitial.classification
                }
                accent="cyan"
              />
              <MetricItem
                label="نصف المحور الأكبر (a)"
                value={
                  refSim.elementsInitial.semi_major_axis !== null
                    ? formatSci(refSim.elementsInitial.semi_major_axis, 4)
                    : '—'
                }
                unit="m"
                accent="amber"
              />
              <MetricItem
                label="اللامركزية (e)"
                value={
                  refSim.elementsInitial.eccentricity !== null
                    ? refSim.elementsInitial.eccentricity.toFixed(6)
                    : '—'
                }
                accent="violet"
              />
              <MetricItem
                label="الزمن الدوري (T)"
                value={
                  refSim.elementsInitial.period ? formatDuration(refSim.elementsInitial.period) : 'غير مقيد'
                }
                accent="emerald"
              />
              <MetricItem
                label="الطاقة النوعية (ε)"
                value={formatSci(refSim.elementsInitial.specific_energy, 4)}
                unit="J/kg"
              />
              <MetricItem
                label="الزخم الزاوي النوعي (h)"
                value={formatSci(refSim.elementsInitial.specific_angular_momentum, 4)}
                unit="m²/s"
              />
              <MetricItem
                label="الكتلة المختزلة (μ)"
                value={formatSci(refSim.reducedMass, 4)}
                unit="kg"
                accent="violet"
              />
              <MetricItem
                label="مسافة الحضيض (r_p)"
                value={
                  refSim.elementsInitial.periapsis !== null
                    ? formatSci(refSim.elementsInitial.periapsis, 3)
                    : '—'
                }
                unit="m"
              />
            </div>
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <PlotlyChart
              title="أداء المكاملات: انحراف الطاقة"
              subtitle="أقصى خطأ نسبي max |E(t) − E₀| / |E₀| (الأقل هو الأفضل)"
              yTitle="Relative Energy Drift"
              yLog
              exportName={`orbitlab_integrator_energy_${presetId}`}
              traces={charts.energyDriftTraces}
            />
            <PlotlyChart
              title="أداء المكاملات: انحراف الزخم الزاوي"
              subtitle="أقصى خطأ نسبي max |L_z(t) − L₀| / |L₀| (الأقل هو الأفضل)"
              yTitle="Relative L_z Drift"
              yLog
              exportName={`orbitlab_integrator_momentum_${presetId}`}
              traces={charts.momentumDriftTraces}
            />
            <PlotlyChart
              title="الطاقة مقابل الزمن (مرجع RK4)"
              subtitle="E(t) = ½m₁v₁² + ½m₂v₂² − Gm₁m₂/r"
              xTitle="Time t (s)"
              yTitle="Energy E (J)"
              exportName={`orbitlab_analysis_energy_time_${presetId}`}
              traces={charts.refEnergyTraces}
            />
            <PlotlyChart
              title="الزخم الزاوي مقابل الزمن (مرجع RK4)"
              subtitle="L_z(t) = m₁(x₁v₁y − y₁v₁x) + m₂(x₂v₂y − y₂v₂x)"
              xTitle="Time t (s)"
              yTitle="L_z (kg·m²/s)"
              exportName={`orbitlab_analysis_momentum_time_${presetId}`}
              traces={charts.refMomentumTraces}
            />
          </section>

          {massRatioTraces.length >= 2 && (
            <PlotlyChart
              title="تحليل نسبة الكتل: الكتلة المختزلة مقابل m₂ / m₁"
              subtitle="مسح مباشر من التجربة الأولى يؤكد بلوغ μ/M قيمتها العظمى 0.25 عند تساوي الكتلتين"
              xTitle="Mass Ratio m₂ / m₁"
              yTitle="Normalized Ratio"
              xLog
              exportName="orbitlab_analysis_mass_ratio"
              traces={massRatioTraces}
            />
          )}

          <div className="obs-card rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-white/[0.08] bg-[#070d18]">
              <h3 className="text-sm font-bold text-slate-100">جدول مقارنة المكاملات العددية</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="bg-[#0b1322] text-slate-200 border-b border-white/[0.08]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">المكامل العددي</th>
                    <th dir="ltr" className="py-3 px-4 font-semibold text-left">الرتبة</th>
                    <th dir="ltr" className="py-3 px-4 font-semibold text-left">الخطوات</th>
                    <th dir="ltr" className="py-3 px-4 font-semibold text-left">أقصى انحراف طاقة</th>
                    <th dir="ltr" className="py-3 px-4 font-semibold text-left">أقصى انحراف Lz</th>
                    <th dir="ltr" className="py-3 px-4 font-semibold text-left">انحراف P الخطي</th>
                    <th dir="ltr" className="py-3 px-4 font-semibold text-left">انحراف COM</th>
                    <th dir="ltr" className="py-3 px-4 font-semibold text-left">زمن التنفيذ (ms)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] text-slate-300 tabular-nums">
                  {results.map((r) => (
                    <tr key={r.solver} className="hover:bg-white/[0.025] transition-colors">
                      <td className="py-3 px-4 font-semibold" style={{ color: SOLVER_META[r.solver].color }}>
                        {SOLVER_META[r.solver].name}
                      </td>
                      <td dir="ltr" className="py-3 px-4 font-mono text-left">
                        {SOLVER_META[r.solver].order}
                      </td>
                      <td dir="ltr" className="py-3 px-4 font-mono text-left">
                        {r.steps}
                      </td>
                      <td dir="ltr" className="py-3 px-4 font-mono text-left">
                        {formatSci(r.energyDrift, 3)}
                      </td>
                      <td dir="ltr" className="py-3 px-4 font-mono text-left">
                        {formatSci(r.angularMomentumDrift, 3)}
                      </td>
                      <td dir="ltr" className="py-3 px-4 font-mono text-left">
                        {formatSci(r.linearMomentumDrift ?? null, 2)}
                      </td>
                      <td dir="ltr" className="py-3 px-4 font-mono text-left">
                        {formatSci(r.comDrift ?? null, 2)}
                      </td>
                      <td dir="ltr" className="py-3 px-4 font-mono text-left">
                        {r.runtimeMs.toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
