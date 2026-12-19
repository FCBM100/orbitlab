import { useCallback, useEffect, useRef, useState } from 'react';
import { Calculator as CalcIcon, Check, Copy, Download, RotateCcw, ChevronDown, ChevronUp } from 'lucide-react';
import { calculateReducedMass, isAbortError } from '../lib/api';
import { exportCsv, exportJson } from '../lib/export';
import { MASS_UNIT_META } from '../lib/metadata';
import { formatSci, parseStrictNumber } from '../lib/utils';
import type { CalculatorResult, MassUnit } from '../types';
import { MathTex } from '../components/MathTex';
import { AlertBox, LoadingState, MetricItem, SectionHeading, SuccessBanner } from '../components/UiPrimitives';

const UNIT_GROUPS: Array<{
  id: string;
  label: string;
  siUnit: string;
  units: Array<{ key: string; label: string; toSi: number }>;
}> = [
  {
    id: 'length',
    label: 'المسافة',
    siUnit: 'm',
    units: [
      { key: 'm', label: 'متر (m)', toSi: 1 },
      { key: 'km', label: 'كيلومتر (km)', toSi: 1e3 },
      { key: 'AU', label: 'وحدة فلكية (AU)', toSi: 1.495978707e11 },
    ],
  },
  {
    id: 'mass',
    label: 'الكتلة',
    siUnit: 'kg',
    units: [
      { key: 'kg', label: 'كيلوغرام (kg)', toSi: 1 },
      { key: 'g', label: 'غرام (g)', toSi: 1e-3 },
      { key: 'M_earth', label: 'كتلة أرضية (M⊕)', toSi: 5.9722e24 },
      { key: 'M_sun', label: 'كتلة شمسية (M☉)', toSi: 1.98847e30 },
    ],
  },
  {
    id: 'time',
    label: 'الزمن',
    siUnit: 's',
    units: [
      { key: 's', label: 'ثانية (s)', toSi: 1 },
      { key: 'day', label: 'يوم (day)', toSi: 86_400 },
      { key: 'year', label: 'سنة يوليانية (year)', toSi: 31_557_600 },
    ],
  },
  {
    id: 'velocity',
    label: 'السرعة',
    siUnit: 'm/s',
    units: [
      { key: 'm/s', label: 'متر/ثانية (m/s)', toSi: 1 },
      { key: 'km/s', label: 'كيلومتر/ثانية (km/s)', toSi: 1e3 },
    ],
  },
  {
    id: 'derived',
    label: 'وحدات SI المشتقة',
    siUnit: 'SI',
    units: [
      { key: 'N', label: 'نيوتن (N = kg·m/s²)', toSi: 1 },
      { key: 'J', label: 'جول (J = kg·m²/s²)', toSi: 1 },
      { key: 'kgm2s', label: 'زخم زاوي (kg·m²/s)', toSi: 1 },
    ],
  },
];

function UnitConverterCard() {
  const [groupIdx, setGroupIdx] = useState(0);
  const group = UNIT_GROUPS[groupIdx];
  const [fromIdx, setFromIdx] = useState(2);
  const [valStr, setValStr] = useState('1');
  const parsed = parseStrictNumber(valStr);
  const safeFrom = group.units[Math.min(fromIdx, group.units.length - 1)];
  const siValue = parsed !== null ? parsed * safeFrom.toSi : null;

  return (
    <div className="obs-card rounded-2xl p-5 md:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-100">محوّل الوحدات الفيزيائية (SI)</h3>
        <span dir="ltr" className="font-mono text-[11px] text-slate-400">
          m · km · AU · kg · g · s · day · year · m/s · km/s · N · J · kg·m²/s
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">الكمية الفيزيائية</label>
          <select
            value={groupIdx}
            onChange={(e) => {
              setGroupIdx(Number(e.target.value));
              setFromIdx(0);
            }}
            className="obs-input w-full h-9 rounded-lg px-2.5 text-xs text-slate-100"
          >
            {UNIT_GROUPS.map((g, i) => (
              <option key={g.id} value={i}>
                {g.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">الوحدة المدخلة</label>
          <select
            value={Math.min(fromIdx, group.units.length - 1)}
            onChange={(e) => setFromIdx(Number(e.target.value))}
            className="obs-input w-full h-9 rounded-lg px-2.5 text-xs text-slate-100"
          >
            {group.units.map((u, i) => (
              <option key={u.key} value={i}>
                {u.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">القيمة</label>
          <input
            dir="ltr"
            type="text"
            value={valStr}
            onChange={(e) => setValStr(e.target.value)}
            className="obs-input w-full h-9 rounded-lg px-2.5 font-mono tabular-nums text-xs text-slate-100"
          />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {group.units.map((u) => {
          const converted = siValue !== null ? siValue / u.toSi : null;
          return (
            <div key={u.key} className="rounded-xl bg-[#050a14] border border-white/[0.06] px-3.5 py-2.5">
              <div className="text-[10.5px] text-slate-400">{u.label}</div>
              <div dir="ltr" className="font-mono text-xs text-sky-200 tabular-nums mt-0.5 text-left">
                {converted !== null ? formatSci(converted, 6) : '—'}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const QUICK_SYSTEMS: Array<{ label: string; m1: string; m2: string; unit: MassUnit }> = [
  { label: 'الأرض والقمر (مرجعي)', m1: '5.9722e24', m2: '7.342e22', unit: 'kg' },
  { label: 'الشمس والأرض', m1: '1', m2: '3.003415e-6', unit: 'solar' },
  { label: 'نجم ثنائي متساوي', m1: '1', m2: '1', unit: 'solar' },
  { label: 'نسبة 100:1 غير متساوية', m1: '100', m2: '1', unit: 'earth' },
];

function MassComparisonVisual({ result }: { result: CalculatorResult }) {
  const m1 = result.si.m1;
  const m2 = result.si.m2;
  const mu = result.si.mu;
  const total = m1 + m2 || 1;
  const comFrac = m2 / total;
  const x1 = 90;
  const x2 = 550;
  const xCom = x1 + (x2 - x1) * comFrac;
  const maxM = Math.max(m1, m2);
  const r1 = 12 + 22 * Math.pow(m1 / maxM, 0.33);
  const r2 = 12 + 22 * Math.pow(m2 / maxM, 0.33);
  const rMu = 9 + 18 * Math.pow(mu / maxM, 0.33);

  return (
    <div className="obs-card rounded-2xl p-5 md:p-6">
      <div className="flex items-center justify-between gap-4 mb-3">
        <h3 className="text-sm font-semibold text-slate-100">مخطط الكتل النسبي وموقع مركز الكتلة</h3>
        <span dir="ltr" className="font-mono text-xs text-teal-300 tabular-nums">
          COM offset = {(comFrac * 100).toFixed(2)}% from m₁
        </span>
      </div>
      <svg viewBox="0 0 640 165" className="w-full h-auto" role="img" aria-label="ميزان مركز الكتلة والكتلة المختزلة">
        <line x1={x1} y1="90" x2={x2} y2="90" stroke="#334155" strokeWidth="3" strokeLinecap="round" />
        <line x1={x1} y1="90" x2={xCom} y2="90" stroke="#f5a524" strokeWidth="3" strokeOpacity="0.65" />
        <line x1={xCom} y1="90" x2={x2} y2="90" stroke="#38bdf8" strokeWidth="3" strokeOpacity="0.65" />

        <polygon points={`${xCom},94 ${xCom - 10},116 ${xCom + 10},116`} fill="#2dd4bf" />
        <text x={xCom} y="133" textAnchor="middle" fill="#5eead4" fontSize="11" fontFamily="IBM Plex Mono">COM</text>

        <circle cx={x1} cy="90" r={r1} fill="#f5a524" />
        <text x={x1} y="150" textAnchor="middle" fill="#fcd34d" fontSize="11" fontFamily="IBM Plex Mono">
          m₁ ({((m1 / total) * 100).toFixed(1)}%)
        </text>

        <circle cx={x2} cy="90" r={r2} fill="#38bdf8" />
        <text x={x2} y="150" textAnchor="middle" fill="#7dd3fc" fontSize="11" fontFamily="IBM Plex Mono">
          m₂ ({((m2 / total) * 100).toFixed(1)}%)
        </text>

        <circle cx={xCom} cy="32" r={rMu * 0.65} fill="#a78bfa" />
        <line x1={xCom} y1="45" x2={xCom} y2="82" stroke="#a78bfa" strokeWidth="1.3" strokeDasharray="3 3" />
        <text
          x={xCom + (xCom > 410 ? -18 : 18)}
          y="36"
          textAnchor={xCom > 410 ? 'end' : 'start'}
          fill="#c4b5fd"
          fontSize="11"
          fontFamily="IBM Plex Mono"
        >
          μ = {formatSci(mu, 3)} kg
        </text>
      </svg>
    </div>
  );
}

export default function Calculator() {
  const [m1Input, setM1Input] = useState('5.9722e24');
  const [m2Input, setM2Input] = useState('7.342e22');
  const [unit, setUnit] = useState<MassUnit>('kg');
  const [result, setResult] = useState<CalculatorResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showSteps, setShowSteps] = useState(true);
  const abortRef = useRef<AbortController | null>(null);
  const reqIdRef = useRef(0);

  const runCalc = useCallback(async (s1: string, s2: string, u: MassUnit, announce = false) => {
    const m1 = parseStrictNumber(s1);
    const m2 = parseStrictNumber(s2);
    if (m1 === null || m2 === null || m1 <= 0 || m2 <= 0) {
      setError('يجب أن تكون الكتلتان m₁ و m₂ أعداداً موجبة صالحة (تقبل الصيغة العلمية مثل 5.97e24).');
      return;
    }
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await calculateReducedMass({ m1, m2, unit: u }, ctrl.signal);
      if (reqId !== reqIdRef.current) return;
      setResult(res);
      if (announce) setStatusMsg('تم حساب الكتلة المختزلة بنجاح عبر محرك الفيزياء.');
    } catch (err) {
      if (reqId !== reqIdRef.current || isAbortError(err)) return;
      setError((err as Error).message);
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    runCalc('5.9722e24', '7.342e22', 'kg');
    return () => {
      reqIdRef.current++;
      abortRef.current?.abort();
    };
  }, [runCalc]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runCalc(m1Input, m2Input, unit, true);
  };

  const handleReset = () => {
    setM1Input('5.9722e24');
    setM2Input('7.342e22');
    setUnit('kg');
    runCalc('5.9722e24', '7.342e22', 'kg', false);
  };

  const handleCopy = async () => {
    if (!result) return;
    const text = [
      'ORBITLAB — Reduced Mass Calculation',
      `Body 1 Mass (m1): ${result.si.m1.toExponential(6)} kg`,
      `Body 2 Mass (m2): ${result.si.m2.toExponential(6)} kg`,
      `Total Mass (M): ${result.si.totalMass.toExponential(6)} kg`,
      `Reduced Mass (mu): ${result.si.mu.toExponential(6)} kg`,
      `mu / M: ${result.results.reducedToTotalRatio.toFixed(6)}`,
      `mu / min(m1, m2): ${result.results.reducedToLighterRatio.toFixed(6)}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setStatusMsg('تم نسخ النتيجة إلى الحافظة.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('تعذر الوصول إلى الحافظة في هذا المتصفح.');
    }
  };

  const handleExportCsv = () => {
    if (!result) return;
    exportCsv(
      ['Quantity', 'Value_SI', 'Unit', 'Input_Unit'],
      [
        ['Body 1 Mass (m1)', result.si.m1, 'kg', result.input.unit],
        ['Body 2 Mass (m2)', result.si.m2, 'kg', result.input.unit],
        ['Total Mass (M)', result.si.totalMass, 'kg', result.input.unit],
        ['Reduced Mass (mu)', result.si.mu, 'kg', result.input.unit],
        ['Reduced-to-Total Ratio (mu/M)', result.results.reducedToTotalRatio, 'dimensionless', '—'],
        ['Reduced-to-Lighter Ratio (mu/m_min)', result.results.reducedToLighterRatio, 'dimensionless', '—'],
      ],
      'orbitlab_reduced_mass_calculation.csv',
    );
  };

  return (
    <div className="max-w-[1440px] mx-auto px-5 md:px-8 py-10 md:py-12">
      <SectionHeading
        eyebrow="أداة حسابية تفاعلية"
        title="حاسبة الكتلة المختزلة"
        description="أدخل أي كتلتين موجبتين بالكيلوغرام أو الغرام أو الكتل الأرضية أو الشمسية؛ تُحوّل القيم داخلياً إلى SI لحساب μ = m₁m₂/(m₁+m₂) مع خطوات الحل."
        actions={
          <>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/[0.12] hover:border-white/[0.28] text-xs text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>إعادة تعيين</span>
            </button>
            {result && (
              <>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/[0.12] hover:border-sky-400/50 text-xs text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-teal-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'تم النسخ' : 'نسخ النتيجة'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/[0.12] hover:border-sky-400/50 text-xs text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تصدير CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportJson(result, 'orbitlab_reduced_mass_calculation.json')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/[0.12] hover:border-sky-400/50 text-xs text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تصدير JSON</span>
                </button>
              </>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        <div className="lg:col-span-4 obs-card rounded-2xl p-6 space-y-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="m1-input" className="block text-xs font-medium text-slate-300 mb-1.5">
                كتلة الجسم الأول (<span dir="ltr" className="font-mono text-amber-300">m₁</span>)
              </label>
              <input
                id="m1-input"
                type="text"
                dir="ltr"
                value={m1Input}
                onChange={(e) => setM1Input(e.target.value)}
                placeholder="5.9722e24"
                className="obs-input w-full h-11 rounded-xl px-3.5 font-mono text-sm text-slate-100 tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="m2-input" className="block text-xs font-medium text-slate-300 mb-1.5">
                كتلة الجسم الثاني (<span dir="ltr" className="font-mono text-sky-300">m₂</span>)
              </label>
              <input
                id="m2-input"
                type="text"
                dir="ltr"
                value={m2Input}
                onChange={(e) => setM2Input(e.target.value)}
                placeholder="7.342e22"
                className="obs-input w-full h-11 rounded-xl px-3.5 font-mono text-sm text-slate-100 tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="unit-select" className="block text-xs font-medium text-slate-300 mb-1.5">
                وحدة الكتلة
              </label>
              <select
                id="unit-select"
                value={unit}
                onChange={(e) => setUnit(e.target.value as MassUnit)}
                className="obs-input w-full h-11 rounded-xl px-3 text-sm text-slate-100"
              >
                {(Object.keys(MASS_UNIT_META) as MassUnit[]).map((u) => (
                  <option key={u} value={u}>
                    {MASS_UNIT_META[u].label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="obs-btn-primary w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl font-semibold text-sm cursor-pointer disabled:opacity-60"
            >
              <CalcIcon className="w-4 h-4" />
              <span>{loading ? 'جارٍ الحساب...' : 'احسب الكتلة المختزلة'}</span>
            </button>
          </form>

          <div className="pt-4 border-t border-white/[0.07] space-y-2">
            <div className="text-xs font-medium text-slate-400 mb-1">أنظمة فلكية مرجعية</div>
            {QUICK_SYSTEMS.map((q) => (
              <button
                key={q.label}
                type="button"
                onClick={() => {
                  setM1Input(q.m1);
                  setM2Input(q.m2);
                  setUnit(q.unit);
                  runCalc(q.m1, q.m2, q.unit, true);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.07] hover:border-sky-400/40 text-xs text-slate-200 flex items-center justify-between cursor-pointer transition-colors"
              >
                <span>{q.label}</span>
                <span dir="ltr" className="font-mono text-[10.5px] text-slate-400">{q.unit}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-8 space-y-5">
          {error && <AlertBox message={error} />}
          {statusMsg && !error && <SuccessBanner message={statusMsg} />}
          {loading && !result && <LoadingState />}

          {result && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <MetricItem label="كتلة الجسم الأول (m₁)" value={formatSci(result.si.m1, 4)} unit="kg" accent="amber" />
                <MetricItem label="كتلة الجسم الثاني (m₂)" value={formatSci(result.si.m2, 4)} unit="kg" accent="cyan" />
                <MetricItem label="الكتلة الكلية (M = m₁ + m₂)" value={formatSci(result.si.totalMass, 4)} unit="kg" />
                <MetricItem label="الكتلة المختزلة (μ)" value={formatSci(result.si.mu, 5)} unit="kg" accent="violet" />
                <MetricItem
                  label="نسبة μ إلى الكلية (μ / M)"
                  value={result.results.reducedToTotalRatio.toFixed(6)}
                  hint="الذروة النظرية: 0.250000"
                  accent="emerald"
                />
                <MetricItem
                  label="خطأ التقريب (1 − μ / m_min)"
                  value={`${((1 - result.results.reducedToLighterRatio) * 100).toFixed(4)}%`}
                  hint={`μ / m_min = ${result.results.reducedToLighterRatio.toFixed(6)}`}
                />
              </div>

              <MassComparisonVisual result={result} />

              <div className="obs-card rounded-2xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowSteps((v) => !v)}
                  className="w-full px-5 py-4 flex items-center justify-between text-right hover:bg-white/[0.02] cursor-pointer"
                >
                  <div className="flex items-center gap-3 flex-wrap">
                    <h3 className="text-sm font-semibold text-slate-100">خطوات الحل الرياضية</h3>
                    <MathTex tex="\mu = \frac{m_1 m_2}{m_1 + m_2}" className="text-sky-200 text-xs" />
                  </div>
                  {showSteps ? (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </button>
                {showSteps && (
                  <div className="px-5 pb-5 space-y-2.5 border-t border-white/[0.06] pt-4">
                    {result.steps.map((step, i) => (
                      <div key={i} className="rounded-xl bg-[#050a14] border border-white/[0.06] p-4 space-y-1.5">
                        <div className="text-xs font-semibold text-sky-300">{step.title}</div>
                        <div dir="ltr" className="font-mono text-xs text-slate-100 overflow-x-auto text-left">
                          {step.expression}
                        </div>
                        <p className="text-[11.5px] text-slate-400">{step.note}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <UnitConverterCard />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
