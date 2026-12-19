import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Pause, Play, Printer, RotateCw } from 'lucide-react';
import { ExperimentScene3D } from '../three/ExperimentScene3D';
import { PlotlyChart, type PlotlyTrace } from '../components/PlotlyChart';
import { AlertBox, LoadingState, MetricItem, SectionHeading, SuccessBanner } from '../components/UiPrimitives';
import { fetchExperimentIndex, isAbortError, runExperiment } from '../lib/api';
import { exportCsv, exportJson } from '../lib/export';
import {
  EXPERIMENT_AR_INFO,
  EXPERIMENT_PARAM_FIELDS,
  METRIC_LABEL_AR,
  SOLVER_META,
} from '../lib/metadata';
import { formatSci, parseStrictNumber } from '../lib/utils';
import type { ExperimentResult, ExperimentSummary, SolverId } from '../types';

type DetailTab = 'overview' | 'procedure' | 'interpretation';

function formatCellValue(val: unknown): string {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return '—';
    return Number.isInteger(val) && Math.abs(val) < 1e6 ? String(val) : formatSci(val, 4);
  }
  return String(val);
}

function humanizeMetricKey(key: string): string {
  if (METRIC_LABEL_AR[key]) return METRIC_LABEL_AR[key];
  return key
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase());
}

export default function Experiments() {
  const [catalog, setCatalog] = useState<ExperimentSummary[]>([]);
  const [selectedId, setSelectedId] = useState('reduced-mass-ratio');
  const [result, setResult] = useState<ExperimentResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [playing3D, setPlaying3D] = useState(true);
  const [tab, setTab] = useState<DetailTab>('overview');
  const [paramDraft, setParamDraft] = useState<Record<string, string>>({});
  const reqIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetchExperimentIndex(ctrl.signal)
      .then((list) => {
        setCatalog(list);
        if (list.length > 0 && !list.some((e) => e.id === selectedId)) {
          setSelectedId(list[0].id);
        }
      })
      .catch(() => {});
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncDefaultDraft = useCallback((id: string) => {
    const fields = EXPERIMENT_PARAM_FIELDS[id] ?? [];
    const next: Record<string, string> = {};
    for (const f of fields) next[f.key] = String(f.defaultValue);
    setParamDraft(next);
  }, []);

  const execute = useCallback(async (id: string, params: Record<string, number> = {}, announce = false) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await runExperiment(id, params, ctrl.signal);
      if (reqId !== reqIdRef.current) return;
      setResult(res);
      if (announce) {
        setStatusMsg(
          `تم تنفيذ التجربة 0${res.number} (${res.table.rows.length} صفاً) خلال ${res.durationMs.toFixed(1)} مللي ثانية.`,
        );
      }
    } catch (err) {
      if (reqId !== reqIdRef.current || isAbortError(err)) return;
      setError((err as Error).message);
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    syncDefaultDraft(selectedId);
    execute(selectedId);
    return () => {
      reqIdRef.current++;
      abortRef.current?.abort();
    };
  }, [selectedId, syncDefaultDraft, execute]);

  const handleRunCustomParams = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric: Record<string, number> = {};
    for (const [k, v] of Object.entries(paramDraft)) {
      const n = parseStrictNumber(v);
      if (n === null) {
        setError(`قيمة المعامل الرقمي «${k}» غير صالحة أو فارغة.`);
        return;
      }
      numeric[k] = n;
    }
    execute(selectedId, numeric, true);
  };

  const handleExportCsv = () => {
    if (!result) return;
    const cols = result.table.columns;
    const rows = result.table.rows.map((row) =>
      Object.values(row).map((v) =>
        typeof v === 'number' || typeof v === 'string' ? v : v == null ? '' : String(v),
      ),
    );
    exportCsv(cols, rows, `orbitlab_experiment_${result.number}_${result.id}.csv`);
  };

  const flatMetrics = useMemo(() => {
    if (!result) return [] as Array<{ label: string; value: string; accent?: 'cyan' | 'amber' | 'emerald' | 'violet' }>;
    const out: Array<{ label: string; value: string; accent?: 'cyan' | 'amber' | 'emerald' | 'violet' }> = [];
    for (const [key, val] of Object.entries(result.metrics ?? {})) {
      if (typeof val === 'number') {
        out.push({ label: humanizeMetricKey(key), value: formatSci(val, 4), accent: 'cyan' });
      } else if (typeof val === 'string') {
        const solverLabel = SOLVER_META[val as SolverId]?.short;
        out.push({ label: humanizeMetricKey(key), value: solverLabel ?? val.toUpperCase(), accent: 'amber' });
      } else if (val && typeof val === 'object' && !Array.isArray(val)) {
        // Handle nested objects such as observedOrders: { euler, verlet, rk4 }
        for (const [subKey, subVal] of Object.entries(val as Record<string, unknown>)) {
          if (typeof subVal === 'number') {
            out.push({
              label: `${humanizeMetricKey(key)} (${subKey.toUpperCase()})`,
              value: subVal.toFixed(4),
              accent: 'emerald',
            });
          }
        }
      }
    }
    return out;
  }, [result]);

  // Group series sharing identical axes into combined scientific comparison charts
  const chartGroups = useMemo(() => {
    if (!result) return [];
    const groups = new Map<
      string,
      {
        title: string;
        xLabel: string;
        yLabel: string;
        xLog: boolean;
        yLog: boolean;
        traces: PlotlyTrace[];
      }
    >();

    result.series.forEach((s, idx) => {
      const key = `${s.xLabel}||${s.yLabel}||${Boolean(s.xLog)}||${Boolean(s.yLog)}`;
      const solverMeta = SOLVER_META[s.label as SolverId];
      const color = solverMeta?.color ?? ['#38bdf8', '#f5b841', '#2dd4bf', '#a78bfa'][idx % 4];
      const trace: PlotlyTrace = {
        x: s.x,
        y: s.y,
        name: solverMeta ? `${solverMeta.name} (${solverMeta.order})` : s.label,
        type: 'scatter',
        mode: s.x.length <= 20 ? 'lines+markers' : 'lines',
        line: { color, width: 2.2 },
        marker: { size: 6 },
      };

      const existing = groups.get(key);
      if (existing) {
        existing.traces.push(trace);
      } else {
        groups.set(key, {
          title: `${s.yLabel} مقابل ${s.xLabel}`,
          xLabel: s.xLabel,
          yLabel: s.yLabel,
          xLog: Boolean(s.xLog),
          yLog: Boolean(s.yLog),
          traces: [trace],
        });
      }
    });

    return Array.from(groups.values());
  }, [result]);

  const paramFields = EXPERIMENT_PARAM_FIELDS[selectedId] ?? [];
  const arInfo = EXPERIMENT_AR_INFO[selectedId];

  return (
    <div className="max-w-[1440px] mx-auto px-5 md:px-8 py-10 md:py-12 space-y-7 animate-rise">
      <SectionHeading
        eyebrow="دراسات حسابية مضبوطة"
        title="مختبر التجارب"
        description="شغّل جميع التجارب البحثية الثماني مباشرةً على محرك الفيزياء مع تصورات ثلاثية الأبعاد تفاعلية، ومعاملات قابلة للتعديل، ومخططات Plotly مجمّعة، وجداول نتائج دقيقة، وتصدير CSV / JSON / PNG / PDF."
        actions={
          result && (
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
                onClick={() => exportJson(result, `orbitlab_experiment_${result.number}_${result.id}.json`)}
                className="obs-panel inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hover:border-sky-400/50 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-teal-400" />
                <span className="font-mono">JSON</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="obs-btn-gold inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>ملخص PDF</span>
              </button>
            </>
          )
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Experiment Index Sidebar */}
        <aside className="no-print lg:col-span-3 space-y-2">
          {catalog.map((exp) => {
            const active = exp.id === selectedId;
            const info = EXPERIMENT_AR_INFO[exp.id];
            return (
              <button
                key={exp.id}
                type="button"
                onClick={() => setSelectedId(exp.id)}
                className={`w-full text-right rounded-xl px-4 py-3 border transition-all cursor-pointer ${
                  active
                    ? 'bg-sky-400/14 border-sky-400/55 text-sky-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                    : 'obs-card text-slate-300 hover:border-white/[0.22] hover:text-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span dir="ltr" className="font-mono text-[10.5px] font-semibold text-sky-400">
                    EXP 0{exp.number}
                  </span>
                </div>
                <div className="text-xs font-semibold mt-1 leading-snug">{info?.title ?? exp.title}</div>
              </button>
            );
          })}
        </aside>

        {/* Active Experiment Workspace */}
        <div className="lg:col-span-9 space-y-6">
          {error && <AlertBox message={error} onRetry={() => execute(selectedId, {}, true)} />}
          {statusMsg && !error && <SuccessBanner message={statusMsg} />}

          {/* Experiment Header & Parameter Controls */}
          <div className="obs-card rounded-2xl p-5 md:p-6 space-y-4 print:bg-white print:border-slate-300">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <p
                  dir="ltr"
                  className="inline-block font-mono text-[11px] font-semibold tracking-wider text-amber-300 mb-1.5 print:text-slate-600"
                >
                  EXPERIMENT 0{result?.number ?? '—'} / 08
                </p>
                <h2 className="text-xl md:text-2xl font-bold text-slate-50 print:text-slate-900">
                  {arInfo?.title ??
                    result?.title ??
                    catalog.find((c) => c.id === selectedId)?.title ??
                    'جارٍ تحميل التجربة...'}
                </h2>
                {(arInfo?.objective || result?.objective) && (
                  <p className="text-sm text-slate-300 mt-1.5 leading-relaxed print:text-slate-700">
                    {arInfo?.objective ?? result?.objective}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => execute(selectedId, {}, true)}
                disabled={loading}
                className="no-print obs-btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <RotateCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>{loading ? 'جارٍ التشغيل...' : 'تشغيل التجربة'}</span>
              </button>
            </div>

            {paramFields.length > 0 && (
              <form
                onSubmit={handleRunCustomParams}
                className="no-print pt-4 border-t border-white/[0.08] flex flex-wrap items-end gap-3"
              >
                {paramFields.map((field) => (
                  <div key={field.key} className="flex-1 min-w-[150px]">
                    <label htmlFor={`param-${field.key}`} className="block text-[11px] text-slate-400 mb-1">
                      {field.label}
                    </label>
                    <input
                      dir="ltr"
                      id={`param-${field.key}`}
                      type="text"
                      value={paramDraft[field.key] ?? ''}
                      onChange={(e) => setParamDraft((p) => ({ ...p, [field.key]: e.target.value }))}
                      className="obs-input w-full h-9 rounded-lg px-2.5 font-mono tabular-nums text-xs text-slate-100"
                    />
                  </div>
                ))}
                <button
                  type="submit"
                  disabled={loading}
                  className="h-9 px-4 rounded-lg border border-sky-400/50 bg-sky-400/14 hover:bg-sky-400/22 text-xs font-semibold text-sky-200 cursor-pointer whitespace-nowrap transition-colors"
                >
                  تطبيق المعاملات
                </button>
              </form>
            )}
          </div>

          {/* Dedicated 3D Visualization */}
          <div className="no-print obs-card rounded-2xl overflow-hidden">
            <div className="relative h-[380px] md:h-[420px] bg-[#05080f]">
              <ExperimentScene3D
                experiment={result}
                experimentId={selectedId}
                playing={playing3D}
              />
              <div className="absolute top-3.5 right-3.5 bg-[#05080f]/92 border border-white/[0.12] rounded-lg px-3 py-1.5 text-[11.5px] text-slate-200 max-w-md pointer-events-none leading-relaxed">
                {arInfo?.caption3d ?? 'تصور علمي ثلاثي الأبعاد تفاعلي لنتائج التجربة.'}
              </div>
              <button
                type="button"
                onClick={() => setPlaying3D((v) => !v)}
                className="absolute bottom-3.5 left-3.5 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#05080f]/92 border border-white/[0.15] hover:border-sky-400/55 text-xs font-medium text-slate-100 cursor-pointer transition-colors"
              >
                {playing3D ? (
                  <Pause className="w-3.5 h-3.5 text-sky-300" />
                ) : (
                  <Play className="w-3.5 h-3.5 text-sky-300" />
                )}
                <span>{playing3D ? 'إيقاف 3D' : 'تشغيل 3D'}</span>
              </button>
            </div>
          </div>

          {loading && !result && <LoadingState label="جارٍ تنفيذ التجربة داخل محرك الفيزياء..." />}

          {result && (
            <>
              {/* Computed Metrics (including nested observedOrders!) */}
              {flatMetrics.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {flatMetrics.map((m) => (
                    <MetricItem key={m.label} label={m.label} value={m.value} accent={m.accent} />
                  ))}
                </div>
              )}

              {/* Scientific Method Tabs */}
              <div className="obs-card rounded-2xl overflow-hidden print:bg-white print:border-slate-300">
                <div className="no-print flex items-center border-b border-white/[0.08] px-3 pt-2 gap-1 overflow-x-auto bg-[#070d18]">
                  {(
                    [
                      ['overview', 'السؤال والفرضية'],
                      ['procedure', 'المتغيرات والإجراء'],
                      ['interpretation', 'التفسير العلمي'],
                    ] as Array<[DetailTab, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTab(id)}
                      className={`px-4 py-2.5 text-xs font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                        tab === id
                          ? 'border-sky-400 text-sky-300 bg-white/[0.03]'
                          : 'border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="p-5 space-y-4 text-sm text-slate-300 leading-relaxed print:text-slate-800">
                  {tab === 'overview' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div>
                        <div className="text-xs font-bold text-sky-300 mb-1.5 print:text-slate-900">
                          السؤال البحثي
                        </div>
                        <p className="text-xs md:text-sm leading-relaxed">{arInfo?.question ?? result.question}</p>
                      </div>
                      <div>
                        <div className="text-xs font-bold text-amber-300 mb-1.5 print:text-slate-900">
                          الفرضية
                        </div>
                        <p className="text-xs md:text-sm leading-relaxed">
                          {arInfo?.hypothesis ?? result.hypothesis}
                        </p>
                      </div>
                    </div>
                  )}

                  {tab === 'procedure' && (
                    <div className="space-y-3 text-xs md:text-sm leading-relaxed">
                      <div>
                        <span className="font-bold text-teal-300">المتغير المستقل: </span>
                        <span>{arInfo?.variable ?? result.independentVariable}</span>
                      </div>
                      <div>
                        <span className="font-bold text-slate-100">المتغيرات المضبوطة: </span>
                        <span dir="ltr" className="inline-block font-mono text-[12px] text-slate-300">
                          {result.controlledVariables.join(' · ')}
                        </span>
                      </div>
                      <div>
                        <span className="font-bold text-slate-100">الإجراء التجريبي: </span>
                        <span>{arInfo?.procedure ?? result.procedure}</span>
                      </div>
                      <div>
                        <span className="font-bold text-slate-100">الكميات المقاسة: </span>
                        <span dir="ltr" className="inline-block font-mono text-[12px] text-slate-300">
                          {result.measuredQuantities.join(' · ')}
                        </span>
                      </div>
                    </div>
                  )}

                  {tab === 'interpretation' && (
                    <div className="space-y-2.5 text-xs md:text-sm leading-relaxed">
                      <p>
                        <strong className="text-slate-100">السلوك المتوقع: </strong>
                        {arInfo?.expected ?? result.expectedBehaviour}
                      </p>
                      <p>{arInfo?.interpretation ?? result.interpretation}</p>
                      <p className="text-[11.5px] text-slate-400 pt-1">
                        زمن التنفيذ الحسابي:{' '}
                        <span dir="ltr" className="font-mono text-slate-300 tabular-nums">
                          {result.durationMs.toFixed(2)} ms
                        </span>
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Combined Interactive Plotly Charts */}
              <div className="grid grid-cols-1 gap-5">
                {chartGroups.map((g, i) => (
                  <PlotlyChart
                    key={`${result.id}-group-${i}`}
                    title={g.title}
                    xTitle={g.xLabel}
                    yTitle={g.yLabel}
                    xLog={g.xLog}
                    yLog={g.yLog}
                    height={330}
                    exportName={`orbitlab_exp_${result.number}_chart_${i + 1}`}
                    traces={g.traces}
                  />
                ))}
              </div>

              {/* Exact Results Table (Indexed by column order to match backend row keys!) */}
              <div className="obs-card rounded-2xl overflow-hidden print:bg-white print:border-slate-300">
                <div className="px-5 py-3.5 border-b border-white/[0.08] bg-[#070d18] flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-100 print:text-slate-900">
                    جدول البيانات المقاسة
                  </h3>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {result.table.rows.length} صف
                  </span>
                </div>
                <div dir="ltr" className="overflow-x-auto max-h-[420px] print:max-h-none">
                  <table className="w-full text-xs text-left">
                    <thead className="sticky top-0 bg-[#0b1322] text-slate-200 border-b border-white/[0.08] print:bg-slate-100 print:text-slate-900">
                      <tr>
                        {result.table.columns.map((col) => (
                          <th key={col} className="py-2.5 px-3.5 font-mono font-medium whitespace-nowrap">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05] text-slate-300 font-mono tabular-nums print:text-slate-800 print:divide-slate-200">
                      {result.table.rows.map((row, rIdx) => {
                        const values = Object.values(row);
                        return (
                          <tr key={rIdx} className="hover:bg-white/[0.025] transition-colors">
                            {result.table.columns.map((col, cIdx) => (
                              <td key={col} className="py-2 px-3.5 whitespace-nowrap">
                                {formatCellValue(values[cIdx])}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
