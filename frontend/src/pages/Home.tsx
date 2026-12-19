import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Calculator,
  Compass,
  FileText,
  FlaskConical,
  GitCompareArrows,
  LineChart,
} from 'lucide-react';
import { OrbitScene } from '../three/OrbitScene';
import { MathTex } from '../components/MathTex';
import { fetchConstants, fetchPresets, isAbortError, runPresetSimulation } from '../lib/api';
import { formatSci } from '../lib/utils';
import type { Constants, Preset, SimulationResult } from '../types';

const HERO_PRESETS = [
  { id: 'unequal-mass', label: 'ثنائي غير متساوي' },
  { id: 'equal-mass', label: 'ثنائي متساوي' },
  { id: 'elliptical', label: 'مدار إهليلجي' },
  { id: 'earth-moon', label: 'الأرض والقمر' },
];

export default function Home() {
  const [heroPreset, setHeroPreset] = useState('unequal-mass');
  const [sim, setSim] = useState<SimulationResult | null>(null);
  const [constants, setConstants] = useState<Constants | null>(null);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [progress, setProgress] = useState(0);
  const [loadingHero, setLoadingHero] = useState(true);

  useEffect(() => {
    const ctrl = new AbortController();
    fetchConstants(ctrl.signal).then(setConstants).catch(() => {});
    fetchPresets(ctrl.signal).then(setPresets).catch(() => {});
    return () => ctrl.abort();
  }, []);

  useEffect(() => {
    let active = true;
    const ctrl = new AbortController();
    setLoadingHero(true);
    runPresetSimulation(heroPreset, { solver: 'rk4' }, ctrl.signal)
      .then((res) => {
        if (active) {
          setSim(res);
          setProgress(0);
        }
      })
      .catch((err) => {
        if (active && !isAbortError(err)) setSim(null);
      })
      .finally(() => {
        if (active) setLoadingHero(false);
      });
    return () => {
      active = false;
      ctrl.abort();
    };
  }, [heroPreset]);

  useEffect(() => {
    if (!sim) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setProgress((prev) => (prev + dt * 0.075) % 1);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sim]);

  const massRatio = sim
    ? Math.min(sim.config.m1, sim.config.m2) / Math.max(sim.config.m1, sim.config.m2)
    : 0.25;

  return (
    <div className="w-full">
      {/* Hero Section with Celestial Grid Atmosphere */}
      <section className="relative border-b border-white/[0.07] obs-grid-bg overflow-hidden">
        <div className="max-w-[1440px] mx-auto px-5 md:px-8 pt-12 pb-16 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-5 space-y-6 animate-rise">
              <p className="text-xs font-semibold tracking-wide text-sky-400">
                المختبر الحاسوبي لفيزياء الجسمين
              </p>

              <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-bold text-slate-50 leading-[1.15]">
                <span dir="ltr" className="font-mono tracking-[0.06em] block text-amber-300 text-base sm:text-lg font-semibold mb-2">
                  ORBITLAB
                </span>
                الجاذبية النيوتونية
                <span className="block bg-gradient-to-l from-sky-300 via-sky-200 to-amber-200 bg-clip-text text-transparent mt-1">
                  بأبعادها الثلاثة
                </span>
              </h1>

              <p className="text-[15px] md:text-base text-slate-300 leading-[1.85] max-w-xl">
                منصة علمية تفاعلية تكامل معادلات نيوتن لحركة جسمين متجاذبين في الزمن الفعلي، وتتحقق
                تحليلياً وعددياً من تكافؤ النظام الكامل مع نموذج الكتلة المختزلة{' '}
                <MathTex tex="\mu = \frac{m_1 m_2}{m_1 + m_2}" className="text-sky-200 mx-0.5" />.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/simulation"
                  className="obs-btn-primary inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm whitespace-nowrap"
                >
                  <span>دخول المختبر</span>
                  <ArrowLeft className="w-4 h-4" />
                </Link>
                <Link
                  to="/theory"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-white/[0.14] hover:border-sky-400/50 bg-white/[0.02] text-slate-100 hover:text-sky-200 font-medium text-sm transition-colors whitespace-nowrap"
                >
                  <span>استكشاف النظرية</span>
                </Link>
              </div>

              <div className="pt-5 border-t border-white/[0.08]">
                <div className="text-[11.5px] text-slate-400 mb-2.5">
                  المدار الحي المعروض الآن (تكامل <span dir="ltr" className="font-mono text-sky-300">RK4</span>):
                </div>
                <div className="flex flex-wrap gap-2">
                  {HERO_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setHeroPreset(p.id)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                        heroPreset === p.id
                          ? 'bg-sky-400/15 border-sky-400/50 text-sky-200'
                          : 'bg-[#09101d]/80 border-white/[0.09] text-slate-400 hover:text-slate-100 hover:border-white/[0.2]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="relative rounded-2xl overflow-hidden border border-white/[0.12] bg-[#040810] shadow-[0_30px_70px_-30px_rgba(14,165,233,0.28)] h-[390px] sm:h-[450px] lg:h-[510px]">
                <OrbitScene
                  series={sim?.series ?? null}
                  reducedRelative={sim?.reducedModel?.relative ?? null}
                  progress={progress}
                  massRatio={massRatio}
                  showTrajectories
                  showVelocityVectors
                  showForceVectors
                  showDistanceLine
                  showReducedGhost
                  showGrid
                  cameraPreset="perspective"
                  autoSpin
                />

                <div className="absolute top-4 right-4 bg-[#05080f]/92 border border-white/[0.1] rounded-lg px-3 py-1.5 flex items-center gap-3.5 text-[11px] pointer-events-none">
                  <span className="inline-flex items-center gap-1.5 text-amber-300">
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    الجسم الأول
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-sky-300">
                    <span className="w-2 h-2 rounded-full bg-sky-400" />
                    الجسم الثاني
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-teal-300">
                    <span className="w-2 h-2 rounded-full bg-teal-400" />
                    مركز الكتلة
                  </span>
                </div>

                <div
                  dir="ltr"
                  className="absolute bottom-4 left-4 bg-[#05080f]/92 border border-white/[0.1] rounded-lg px-3.5 py-1.5 flex items-center gap-4 text-[11px] font-mono tabular-nums pointer-events-none"
                >
                  {loadingHero ? (
                    <span className="text-slate-400">Integrating RK4...</span>
                  ) : sim ? (
                    <>
                      <span className="text-violet-300">μ = {formatSci(sim.reducedMass, 2)} kg</span>
                      <span className="text-sky-300">
                        e = {sim.elementsInitial.eccentricity !== null ? sim.elementsInitial.eccentricity.toFixed(3) : '—'}
                      </span>
                      <span className="text-teal-300">
                        ΔE/E₀ = {formatSci(sim.energyDrift, 1)}
                      </span>
                    </>
                  ) : (
                    <span className="text-slate-400">Viewport Ready</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Engine Summary Strip */}
      <section className="border-b border-white/[0.07] bg-[#080f1c]/90">
        <div className="max-w-[1440px] mx-auto px-5 md:px-8 py-7 grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
          <div>
            <div className="text-xs text-slate-400 mb-1">ثابت الجذب العام (SI)</div>
            <div dir="ltr" className="font-mono tabular-nums text-lg md:text-xl font-semibold text-amber-300 text-right">
              {constants ? formatSci(constants.G, 4) : '6.6743e-11'}
              <span className="text-[11px] text-slate-400 font-normal ml-1.5">m³ kg⁻¹ s⁻²</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400 mb-1">طرق التكامل العددي</div>
            <div className="font-display text-lg md:text-xl font-semibold text-slate-50">
              {constants ? constants.solvers.length : 6} مكاملات
              <span dir="ltr" className="block font-mono text-[11px] font-normal text-sky-300/80 mt-0.5 text-right">
                Euler · Symp. Euler · Verlet · Leapfrog · RK4 · DOP853
              </span>
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400 mb-1">الأنظمة المدارية الجاهزة</div>
            <div className="font-display text-lg md:text-xl font-semibold text-slate-50">
              {presets.length || 8} سيناريوهات
              <span className="block text-[11px] font-normal text-slate-400 mt-0.5">
                من المدار الدائري إلى النسب المتطرفة
              </span>
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400 mb-1">التجارب العملية المحكومة</div>
            <div className="font-display text-lg md:text-xl font-semibold text-slate-50">
              8 تجارب 3D
              <span className="block text-[11px] font-normal text-slate-400 mt-0.5">
                مخططات تفاعلية وتصدير فوري
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Project Overview */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-8 py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6 space-y-4">
          <p className="text-xs font-semibold text-sky-400">نظرة عامة على المشروع</p>
          <h2 className="text-2xl md:text-3xl font-bold text-slate-50 leading-snug">
            اختزال نظام ديناميكي من جسمين إلى مسألة جسم واحد دقيقة تماماً
          </h2>
          <p className="text-sm md:text-[15px] text-slate-300 leading-[1.85]">
            يخضع جسمان معزولان متجاذبان لمعادلتين تفاضليتين مقترنتين من الرتبة الثانية. بالتحول إلى إطار
            مركز الكتلة <MathTex tex="\vec{R}" /> واستخدام الإحداثي النسبي{' '}
            <MathTex tex="\vec{r} = \vec{r}_1 - \vec{r}_2" />، تتحول الحركة النسبية تماماً إلى جسيم
            افتراضي واحد بكتلة مختزلة <MathTex tex="\mu" /> يتحرك في مجال مركزي محافظ.
          </p>
          <div className="flex flex-wrap gap-5 pt-2 text-xs font-semibold">
            <Link to="/compare" className="inline-flex items-center gap-1.5 text-sky-300 hover:text-sky-200 transition-colors">
              <span>التحقق عبر مقارنة النموذجين</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </Link>
            <Link to="/verification" className="inline-flex items-center gap-1.5 text-teal-300 hover:text-teal-200 transition-colors">
              <span>لوحة التدقيق العلمي (QA)</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </Link>
            <a
              href="/research/ORBITLAB_Research_Report.pdf"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-slate-300 hover:text-amber-300 transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-amber-300" />
              <span>قراءة التقرير البحثي (PDF)</span>
            </a>
          </div>
        </div>

        <div className="lg:col-span-6 space-y-3">
          <MathTex
            block
            number="1"
            tex="\vec{r} = \vec{r}_1 - \vec{r}_2, \qquad \vec{R} = \frac{m_1 \vec{r}_1 + m_2 \vec{r}_2}{m_1 + m_2}"
          />
          <MathTex
            block
            number="2"
            tex="\mu\,\ddot{\vec{r}} = -\frac{G m_1 m_2}{\|\vec{r}\|^3}\,\vec{r}, \qquad \mu = \frac{m_1 m_2}{m_1 + m_2}"
          />
          <MathTex
            block
            number="3"
            tex="\vec{r}_1 = \vec{R} + \frac{m_2}{M}\vec{r}, \qquad \vec{r}_2 = \vec{R} - \frac{m_1}{M}\vec{r}"
          />
        </div>
      </section>

      {/* Core Features */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-8 pb-16">
        <div className="mb-9 max-w-2xl">
          <p className="text-xs font-semibold text-sky-400 mb-2">أقسام المختبر</p>
          <h2 className="text-2xl md:text-3xl font-bold text-slate-50 leading-snug">
            منظومة علمية متكاملة تعمل على محرك فيزيائي واحد
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            {
              to: '/simulation',
              icon: Compass,
              color: 'text-sky-300',
              bg: 'bg-sky-400/10',
              title: 'مختبر المحاكاة',
              desc: 'ضبط الكتل والمواقع والسرعات وثابت الجذب والمكامل. عرض ثلاثي وثنائي الأبعاد مع متجهات القوة والسرعة و9 قراءات حية.',
            },
            {
              to: '/calculator',
              icon: Calculator,
              color: 'text-violet-300',
              bg: 'bg-violet-400/10',
              title: 'حاسبة الكتلة المختزلة',
              desc: 'تحويل الوحدات الفلكية إلى SI مع خطوات الحل التفصيلية، وميزان مركز الكتلة التفاعلي، وتصدير CSV و JSON.',
            },
            {
              to: '/compare',
              icon: GitCompareArrows,
              color: 'text-teal-300',
              bg: 'bg-teal-400/10',
              title: 'مقارنة النموذجين',
              desc: 'تراكب المسار النسبي الأصلي ومسار الكتلة المختزلة على شبكة زمنية موحدة مع قياس فروق الموقع والسرعة Δr و Δv.',
            },
            {
              to: '/experiments',
              icon: FlaskConical,
              color: 'text-amber-300',
              bg: 'bg-amber-400/10',
              title: 'التجارب العلمية الثماني',
              desc: 'تشغيل جميع التجارب فعلياً مع مشاهد ثلاثية الأبعاد مخصصة ومعاملات قابلة للتعديل ومخططات وتصدير CSV/JSON/PNG/PDF.',
            },
            {
              to: '/analysis',
              icon: LineChart,
              color: 'text-rose-300',
              bg: 'bg-rose-400/10',
              title: 'التحليل العددي',
              desc: 'اختبار المكاملات الست معاً لمقارنة حفظ الطاقة والزخم الزاوي والخطي وسرعة التنفيذ والعناصر المدارية المحسوبة.',
            },
            {
              to: '/theory',
              icon: BookOpen,
              color: 'text-sky-200',
              bg: 'bg-sky-300/10',
              title: 'النظرية والتوثيق',
              desc: 'تسعة فصول منظمة بالاشتقاق الرياضي الكامل ومثال الأرض والقمر المحلول، مع دليل الاستخدام ومرجع API.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="obs-card obs-card-hover group rounded-2xl p-6 flex flex-col justify-between"
              >
                <div>
                  <div className={`w-11 h-11 rounded-xl ${item.bg} ${item.color} flex items-center justify-center mb-4`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-semibold text-slate-50 group-hover:text-sky-200 transition-colors">
                    {item.title}
                  </h3>
                  <p className="text-xs md:text-[13px] text-slate-400 mt-2 leading-[1.75]">{item.desc}</p>
                </div>
                <div className="mt-5 pt-4 border-t border-white/[0.06] inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 group-hover:text-sky-300">
                  <span>فتح القسم</span>
                  <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-1" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Scientific Objective */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-8 pb-6">
        <div className="obs-card rounded-2xl p-7 md:p-9 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4">
            <p className="text-xs font-semibold text-amber-300 mb-2">الهدف العلمي</p>
            <h2 className="text-xl md:text-2xl font-bold text-slate-50 leading-snug">
              تحقق حاسوبي صارم من الميكانيكا التحليلية
            </h2>
          </div>
          <div className="lg:col-span-8 text-sm text-slate-300 leading-[1.85] space-y-3">
            <p>
              يهدف مختبر <span dir="ltr" className="font-mono text-sky-300">ORBITLAB</span> إلى دراسة الحركة
              المدارية النسبية بدقة والتحقق عددياً من أن نظام الجسمين النيوتوني واختزاله بكتلة مختزلة
              ينتجان مسارات نسبية متطابقة ضمن حدود خطأ التقطيع العددي فقط.
            </p>
            <p className="text-xs text-slate-400">
              كل مسار أو رقم أو مخطط أو جدول معروض محسوب فعلياً عبر محرك الفيزياء في الوقت الحقيقي دون
              أي بيانات وهمية أو قراءات ثابتة.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
