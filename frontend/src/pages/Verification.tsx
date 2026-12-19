import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Download, Play, ShieldCheck, XCircle, AlertTriangle } from 'lucide-react';
import { PlotlyChart } from '../components/PlotlyChart';
import { AlertBox, LoadingState, MetricItem, SectionHeading } from '../components/UiPrimitives';
import { isAbortError, runScientificAudit } from '../lib/api';
import { exportCsv, exportJson } from '../lib/export';
import { SOLVER_META } from '../lib/metadata';
import { formatSci } from '../lib/utils';
import type { AuditReport, AuditStatus, SolverId } from '../types';

const CATEGORY_AR: Record<string, string> = {
  all: 'الكل',
  'requested-suite': 'الاختبارات السبعة المطلوبة',
  'physics-math': 'الفيزياء والرياضيات',
  integrators: 'المكاملات العددية',
  orbits: 'أنواع المدارات',
  'solar-system': 'النظام الشمسي',
  convergence: 'التقارب والدقة',
  'edge-cases': 'الحالات الحدية والوحدات',
  'independent-ref': 'المراجع التحليلية المستقلة',
  collisions: 'التصادمات والدقة الهندسية',
};

function StatusBadge({ status }: { status: AuditStatus }) {
  if (status === 'PASS') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-500/15 border border-teal-400/35 text-teal-300 font-mono text-[10.5px] font-semibold">
        <CheckCircle2 className="w-3 h-3" />
        PASS
      </span>
    );
  }
  if (status === 'FAIL') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/15 border border-rose-400/35 text-rose-300 font-mono text-[10.5px] font-semibold">
        <XCircle className="w-3 h-3" />
        FAIL
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/35 text-amber-300 font-mono text-[10.5px] font-semibold">
      <AlertTriangle className="w-3 h-3" />
      UNSUPPORTED
    </span>
  );
}

export default function Verification() {
  const [report, setReport] = useState<AuditReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<string>('all');
  const abortRef = useRef<AbortController | null>(null);
  const reqIdRef = useRef(0);

  const execute = useCallback(async (forceRefresh = false) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const data = await runScientificAudit(ctrl.signal, forceRefresh);
      if (reqId !== reqIdRef.current) return;
      setReport(data);
    } catch (err) {
      if (reqId !== reqIdRef.current || isAbortError(err)) return;
      setError((err as Error).message);
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    execute(false);
    return () => {
      reqIdRef.current++;
      abortRef.current?.abort();
    };
  }, [execute]);

  const filteredTests = useMemo(() => {
    if (!report) return [];
    if (category === 'all') return report.tests;
    return report.tests.filter((t) => t.category === category);
  }, [report, category]);

  const convergenceTraces = useMemo(() => {
    if (!report) return [];
    const solvers: SolverId[] = ['euler', 'symplectic-euler', 'verlet', 'leapfrog', 'rk4'];
    return solvers.map((solver) => {
      const rows = report.convergence.filter((r) => r.solver === solver);
      return {
        x: rows.map((r) => r.N),
        y: rows.map((r) => Math.max(r.posErrorRel, 1e-16)),
        name: `${SOLVER_META[solver].short} (${SOLVER_META[solver].order})`,
        type: 'scatter' as const,
        mode: 'lines+markers' as const,
        line: { color: SOLVER_META[solver].color, width: 2.2 },
        marker: { size: 6 },
      };
    });
  }, [report]);

  const handleExportTestsCsv = () => {
    if (!report) return;
    exportCsv(
      ['ID', 'Category', 'Name', 'Expected', 'Calculated', 'Error', 'ErrorType', 'Tolerance', 'Status', 'FailureReason', 'AppliedFix'],
      report.tests.map((t) => [
        t.id,
        t.category,
        t.name,
        t.expected,
        t.calculated,
        t.relativeError,
        t.errorType,
        t.tolerance,
        t.status,
        t.failureReason ?? '',
        t.appliedFix ?? '',
      ]),
      'orbitlab_scientific_audit_tests.csv',
    );
  };

  const handleExportConvCsv = () => {
    if (!report) return;
    exportCsv(
      ['Solver', 'N', 'dt_s', 'PosErrorRel', 'VelErrorRel', 'EnergyErrorRel', 'AngularMomentumErrorRel', 'LinearMomentumErrorRel', 'EccentricityErrorAbs'],
      report.convergence.map((r) => [
        r.solver,
        r.N,
        r.dt,
        r.posErrorRel,
        r.velErrorRel,
        r.energyErrorRel,
        r.angularMomentumErrorRel,
        r.linearMomentumErrorRel,
        r.eccentricityErrorAbs,
      ]),
      'orbitlab_convergence_N100_9600.csv',
    );
  };

  return (
    <div className="max-w-[1440px] mx-auto px-5 md:px-8 py-10 md:py-12 space-y-8 animate-rise">
      <SectionHeading
        eyebrow="ضمان الجودة العلمية والتحقق العددي المباشر"
        title="لوحة التدقيق العلمي (QA)"
        description="تشغيل مباشر لحزمة الاختبارات المستقلة داخل محرك ORBITLAB الفعلي: قوانين نيوتن والحفظ ثلاثي وثنائي الأبعاد، المكاملات الستة، اختبار النظام الشمسي المرجعي، تقارب الشبكة من N=100 حتى 9600، والحالات الحدية."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => execute(true)}
              disabled={loading}
              className="obs-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{loading ? 'جارٍ التدقيق...' : 'إعادة تشغيل التدقيق'}</span>
            </button>
            {report && (
              <>
                <button
                  type="button"
                  onClick={handleExportTestsCsv}
                  className="obs-panel inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hover:border-sky-400/50 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-sky-400" />
                  <span className="font-mono">Tests CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportConvCsv}
                  className="obs-panel inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hover:border-sky-400/50 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-amber-400" />
                  <span className="font-mono">Conv CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportJson(report, 'orbitlab_scientific_audit_report.json')}
                  className="obs-panel inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hover:border-sky-400/50 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-teal-400" />
                  <span className="font-mono">JSON</span>
                </button>
              </>
            )}
          </div>
        }
      />

      {error && <AlertBox message={error} onRetry={() => execute(true)} />}
      {loading && !report && (
        <LoadingState label="جارٍ تنفيذ 80 فحصاً واختباراً فيزيائياً وعددياً وحساب جداول التقارب..." />
      )}

      {report && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            <MetricItem
              label="الاختبارات الناجحة (PASS)"
              value={`${report.summary.passed} / ${report.summary.total}`}
              hint={`زمن التنفيذ: ${report.durationMs.toFixed(1)} ms`}
              accent="emerald"
            />
            <MetricItem
              label="الاختبارات الفاشلة (FAIL)"
              value={String(report.summary.failed)}
              hint={report.summary.failed === 0 ? 'لا توجد إخفاقات نشطة' : 'يتطلب معالجة'}
              accent={report.summary.failed === 0 ? 'emerald' : 'rose'}
            />
            <MetricItem
              label="رتبة تقارب RK4 المقاسة"
              value={report.highlights.rk4ObservedOrder?.toFixed(3) ?? '—'}
              hint={`Verlet: ${report.highlights.verletObservedOrder?.toFixed(3) ?? '—'} · Euler: ${report.highlights.eulerObservedOrder?.toFixed(3) ?? '—'}`}
              accent="cyan"
            />
            <MetricItem
              label="إغلاق مدار الشمس–الأرض (RK4)"
              value={formatSci(report.highlights.solarClosureRel, 3)}
              hint={`ΔE: ${formatSci(report.highlights.solarEnergyDriftRk4, 2)} · ΔL: ${formatSci(report.highlights.solarAngularMomentumDriftRk4, 2)}`}
              accent="amber"
            />
          </div>

          <div className="obs-panel rounded-xl px-5 py-3.5 text-xs text-slate-300 leading-relaxed flex items-start gap-3 border-r-2 border-r-teal-400">
            <ShieldCheck className="w-4 h-4 text-teal-300 shrink-0 mt-0.5" />
            <div>
              <strong className="text-teal-200">ملخص الشفافية العلمية:</strong> تُنفّذ جميع الأرقام أعلاه وأدناه لحظياً
              في الخادم دون أي نتائج مسبقة أو قيم محقونة. يُصنَّف نظام الثلاثة أجسام بصراحة كـ{' '}
              <span dir="ltr" className="font-mono text-amber-300">UNSUPPORTED</span> لأنه خارج نطاق نموذج الجسمين،
              كما يُوثّق وضع <span dir="ltr" className="font-mono text-sky-300">dop853</span> بوصفه تنفيذاً فعلياً
              لـ Dormand–Prince 5(4) التكيفي مع استيفاء رباعي كثيف.
            </div>
          </div>

          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-slate-100">سجل نتائج الاختبارات ({filteredTests.length})</h2>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(CATEGORY_AR).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCategory(key)}
                    className={`px-3 py-1.5 rounded-lg text-[11.5px] font-medium border cursor-pointer transition-colors ${
                      category === key
                        ? 'bg-sky-400/18 border-sky-400/50 text-sky-200'
                        : 'bg-white/[0.02] border-white/[0.08] text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="obs-card rounded-2xl overflow-hidden">
              <div className="overflow-x-auto max-h-[540px]">
                <table className="w-full text-xs text-right">
                  <thead className="sticky top-0 bg-[#0b1322] text-slate-200 border-b border-white/[0.08]">
                    <tr>
                      <th className="py-3 px-3.5 font-semibold whitespace-nowrap">الحالة</th>
                      <th className="py-3 px-3.5 font-semibold">اسم الاختبار</th>
                      <th className="py-3 px-3.5 font-semibold whitespace-nowrap">الفئة</th>
                      <th dir="ltr" className="py-3 px-3.5 font-semibold text-left whitespace-nowrap">المتوقع</th>
                      <th dir="ltr" className="py-3 px-3.5 font-semibold text-left whitespace-nowrap">المحسوب</th>
                      <th dir="ltr" className="py-3 px-3.5 font-semibold text-left whitespace-nowrap">الخطأ</th>
                      <th dir="ltr" className="py-3 px-3.5 font-semibold text-left whitespace-nowrap">الحد المقبول</th>
                      <th className="py-3 px-3.5 font-semibold">السبب / الإصلاح المُطبّق</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] text-slate-300 tabular-nums">
                    {filteredTests.map((t) => (
                      <tr key={t.id} className="hover:bg-white/[0.025] transition-colors align-top">
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          <StatusBadge status={t.status} />
                        </td>
                        <td className="py-2.5 px-3.5 font-medium text-slate-100 min-w-[220px]">{t.name}</td>
                        <td className="py-2.5 px-3.5 text-slate-400 whitespace-nowrap">
                          {CATEGORY_AR[t.category] ?? t.category}
                        </td>
                        <td dir="ltr" className="py-2.5 px-3.5 font-mono text-left whitespace-nowrap text-slate-300">
                          {t.expected}
                        </td>
                        <td dir="ltr" className="py-2.5 px-3.5 font-mono text-left whitespace-nowrap text-sky-200">
                          {t.calculated}
                        </td>
                        <td dir="ltr" className="py-2.5 px-3.5 font-mono text-left whitespace-nowrap">
                          {t.relativeError !== null ? formatSci(t.relativeError, 2) : '—'}
                        </td>
                        <td dir="ltr" className="py-2.5 px-3.5 font-mono text-left whitespace-nowrap text-slate-400">
                          {t.tolerance}
                        </td>
                        <td className="py-2.5 px-3.5 text-[11px] text-slate-400 min-w-[220px] leading-relaxed">
                          {t.failureReason && <div className="text-amber-300">{t.failureReason}</div>}
                          {t.appliedFix && <div className="text-teal-300">إصلاح: {t.appliedFix}</div>}
                          {!t.failureReason && !t.appliedFix && '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <PlotlyChart
              title="منحنى تقارب الدقة العددية (t = 0.75T, N = 100 → 9600)"
              subtitle="الخطأ النسبي للموقع مقابل عدد الخطوات N على مقياس لوغاريتمي مزدوج (إثبات الرتب 1، 2، 4)"
              xTitle="Steps N"
              yTitle="Relative Position Error"
              xLog
              yLog
              height={360}
              exportName="orbitlab_convergence_audit"
              traces={convergenceTraces}
            />

            <div className="obs-card rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/[0.08] bg-[#070d18]">
                <h3 className="text-sm font-bold text-slate-100">
                  جدول التقارب العددي التفصيلي (N = 100, 300, 600, 1200, 2400, 4800, 9600)
                </h3>
              </div>
              <div dir="ltr" className="overflow-x-auto max-h-[420px]">
                <table className="w-full text-xs text-left">
                  <thead className="sticky top-0 bg-[#0b1322] text-slate-200 border-b border-white/[0.08]">
                    <tr>
                      <th className="py-2.5 px-3.5 font-mono">Solver</th>
                      <th className="py-2.5 px-3.5 font-mono">N</th>
                      <th className="py-2.5 px-3.5 font-mono">dt (s)</th>
                      <th className="py-2.5 px-3.5 font-mono">Pos Err</th>
                      <th className="py-2.5 px-3.5 font-mono">Vel Err</th>
                      <th className="py-2.5 px-3.5 font-mono">E Drift</th>
                      <th className="py-2.5 px-3.5 font-mono">L Drift</th>
                      <th className="py-2.5 px-3.5 font-mono">P Drift</th>
                      <th className="py-2.5 px-3.5 font-mono">|Δe|</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] text-slate-300 font-mono tabular-nums">
                    {report.convergence.map((r) => (
                      <tr key={`${r.solver}-${r.N}`} className="hover:bg-white/[0.025]">
                        <td className="py-2 px-3.5 font-semibold" style={{ color: SOLVER_META[r.solver].color }}>
                          {SOLVER_META[r.solver].short}
                        </td>
                        <td className="py-2 px-3.5">{r.N}</td>
                        <td className="py-2 px-3.5">{formatSci(r.dt, 3)}</td>
                        <td className="py-2 px-3.5">{formatSci(r.posErrorRel, 2)}</td>
                        <td className="py-2 px-3.5">{formatSci(r.velErrorRel, 2)}</td>
                        <td className="py-2 px-3.5">{formatSci(r.energyErrorRel, 2)}</td>
                        <td className="py-2 px-3.5">{formatSci(r.angularMomentumErrorRel, 2)}</td>
                        <td className="py-2 px-3.5">{formatSci(r.linearMomentumErrorRel, 2)}</td>
                        <td className="py-2 px-3.5">{formatSci(r.eccentricityErrorAbs, 2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
