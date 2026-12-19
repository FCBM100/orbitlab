import { Link } from 'react-router-dom';
import { ArrowLeft, Calculator, Compass } from 'lucide-react';
import { MathTex } from '../components/MathTex';
import { SectionHeading } from '../components/UiPrimitives';

const CHAPTERS = [
  { id: 'newtons-laws', num: '01', title: 'قوانين نيوتن للحركة' },
  { id: 'gravitation', num: '02', title: 'قانون الجذب العام' },
  { id: 'two-body', num: '03', title: 'صياغة مشكلة الجسمين' },
  { id: 'center-of-mass', num: '04', title: 'مركز الكتلة' },
  { id: 'relative-motion', num: '05', title: 'الحركة النسبية والاستعادة' },
  { id: 'reduced-mass', num: '06', title: 'الكتلة المختزلة' },
  { id: 'derivation', num: '07', title: 'الاشتقاق الرياضي الكامل' },
  { id: 'orbital-mechanics', num: '08', title: 'الميكانيكا المدارية' },
  { id: 'conservation', num: '09', title: 'قوانين الحفظ' },
];

const NOMENCLATURE = [
  { sym: 'm_1, m_2', desc: 'كتلتا الجسم الأول والثاني', unit: 'kg' },
  { sym: 'M = m_1 + m_2', desc: 'الكتلة الكلية للنظام المعزول', unit: 'kg' },
  { sym: '\\mu = \\frac{m_1 m_2}{m_1 + m_2}', desc: 'الكتلة المختزلة للنظام المكافئ', unit: 'kg' },
  { sym: '\\vec{r}_1, \\vec{r}_2', desc: 'متجهي الموقع في إطار القصور الذاتي', unit: 'm' },
  { sym: '\\vec{R}', desc: 'متجه موقع مركز الكتلة المشترك', unit: 'm' },
  { sym: '\\vec{r} = \\vec{r}_1 - \\vec{r}_2', desc: 'متجه الموقع النسبي (يطابق محرك الفيزياء)', unit: 'm' },
  { sym: '\\vec{v} = \\vec{v}_1 - \\vec{v}_2', desc: 'متجه السرعة النسبية', unit: 'm/s' },
  { sym: 'G', desc: 'ثابت الجذب العام (6.67430 × 10⁻¹¹)', unit: 'm³ kg⁻¹ s⁻²' },
  { sym: 'F', desc: 'مقدار قوة الجاذبية المتبادلة', unit: 'N' },
  { sym: 'E', desc: 'الطاقة الميكانيكية الكلية (حركية + كامنة)', unit: 'J' },
  { sym: '\\varepsilon', desc: 'الطاقة المدارية النوعية', unit: 'J/kg' },
  { sym: '\\vec{L}', desc: 'الزخم الزاوي الكلي (مركبة L_z في المستوي)', unit: 'kg m²/s' },
  { sym: 'e', desc: 'اللامركزية المدارية (تحدد نوع المخروطي)', unit: 'بدون وحدة' },
  { sym: 'a', desc: 'نصف المحور الأكبر للمدار', unit: 'm' },
  { sym: 't', desc: 'زمن المحاكاة', unit: 's' },
];

function TwoBodyGeometrySvg() {
  return (
    <div className="obs-card rounded-2xl p-5 md:p-6">
      <svg viewBox="0 0 680 280" className="w-full h-auto" role="img" aria-label="مخطط هندسي لنظام الجسمين">
        <defs>
          <marker id="arrAmber" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 Z" fill="#f5a524" />
          </marker>
          <marker id="arrCyan" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 Z" fill="#38bdf8" />
          </marker>
          <marker id="arrTeal" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 Z" fill="#2dd4bf" />
          </marker>
          <marker id="arrViolet" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 Z" fill="#a78bfa" />
          </marker>
          <marker id="arrRose" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 Z" fill="#fb7185" />
          </marker>
        </defs>

        <line x1="60" y1="230" x2="620" y2="230" stroke="#334155" strokeWidth="1" />
        <line x1="60" y1="230" x2="60" y2="26" stroke="#334155" strokeWidth="1" />
        <text x="48" y="250" fill="#64748b" fontSize="11" fontFamily="IBM Plex Mono">O (Inertial Origin)</text>

        <line x1="60" y1="230" x2="196" y2="146" stroke="#f5a524" strokeWidth="1.6" strokeDasharray="5 3" markerEnd="url(#arrAmber)" />
        <text x="108" y="176" fill="#fcd34d" fontSize="12" fontFamily="IBM Plex Mono">r₁</text>

        <line x1="60" y1="230" x2="310" y2="119" stroke="#2dd4bf" strokeWidth="1.6" strokeDasharray="5 3" markerEnd="url(#arrTeal)" />
        <text x="200" y="184" fill="#5eead4" fontSize="12" fontFamily="IBM Plex Mono">R (COM)</text>

        <line x1="60" y1="230" x2="508" y2="79" stroke="#38bdf8" strokeWidth="1.6" strokeDasharray="5 3" markerEnd="url(#arrCyan)" />
        <text x="348" y="164" fill="#7dd3fc" fontSize="12" fontFamily="IBM Plex Mono">r₂</text>

        <line x1="504" y1="78" x2="225" y2="138" stroke="#a78bfa" strokeWidth="2.3" markerEnd="url(#arrViolet)" />
        <text x="336" y="88" fill="#c4b5fd" fontSize="13" fontFamily="IBM Plex Mono" fontWeight="600">
          r = r₁ − r₂
        </text>

        <line x1="220" y1="149" x2="275" y2="137" stroke="#fb7185" strokeWidth="2" markerEnd="url(#arrRose)" />
        <text x="238" y="165" fill="#fda4af" fontSize="11" fontFamily="IBM Plex Mono">F₁₂</text>

        <line x1="492" y1="90" x2="437" y2="102" stroke="#fb7185" strokeWidth="2" markerEnd="url(#arrRose)" />
        <text x="430" y="120" fill="#fda4af" fontSize="11" fontFamily="IBM Plex Mono">F₂₁ = −F₁₂</text>

        <g transform="translate(316,116)">
          <circle r="11" fill="none" stroke="#2dd4bf" strokeWidth="1.4" strokeOpacity="0.7" />
          <line x1="-6" y1="0" x2="6" y2="0" stroke="#2dd4bf" strokeWidth="1.8" />
          <line x1="0" y1="-6" x2="0" y2="6" stroke="#2dd4bf" strokeWidth="1.8" />
          <text x="-16" y="-16" fill="#5eead4" fontSize="11" fontFamily="IBM Plex Mono">COM</text>
        </g>

        <circle cx="204" cy="142" r="24" fill="#f5a524" fillOpacity="0.18" />
        <circle cx="204" cy="142" r="15" fill="#f5a524" />
        <text x="195" y="146" fill="#05080f" fontSize="11" fontFamily="IBM Plex Mono" fontWeight="700">m₁</text>

        <circle cx="516" cy="75" r="15" fill="#38bdf8" fillOpacity="0.18" />
        <circle cx="516" cy="75" r="9.5" fill="#38bdf8" />
        <text x="534" y="79" fill="#7dd3fc" fontSize="12" fontFamily="IBM Plex Mono" fontWeight="600">m₂</text>
      </svg>
      <p className="text-xs text-slate-400 mt-3 leading-relaxed">
        الشكل 1: نظام إحداثيات الجسمين المطابق لاصطلاح الإشارة في محرك الفيزياء:{' '}
        <span dir="ltr" className="font-mono text-violet-300">r = r₁ − r₂</span> يتجه من الجسم الثاني إلى الأول،
        وتعمل قوة التجاذب <span dir="ltr" className="font-mono text-rose-300">F₁₂</span> باتجاه{' '}
        <span dir="ltr" className="font-mono">−r</span>.
      </p>
    </div>
  );
}

export default function Theory() {
  return (
    <div className="max-w-[1440px] mx-auto px-5 md:px-8 py-10 md:py-12">
      <SectionHeading
        eyebrow="المرجع التحليلي"
        title="النظرية والاشتقاق الرياضي"
        description="مرجع منظم يطابق التقرير البحثي الأكاديمي، ويعتمد اصطلاح الإحداثيات ذاته المنفّذ في محرك الفيزياء (r = r₁ − r₂)."
        actions={
          <>
            <Link
              to="/calculator"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-white/[0.12] hover:border-sky-400/50 text-xs font-medium text-slate-200 whitespace-nowrap"
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>فتح الحاسبة</span>
            </Link>
            <Link
              to="/simulation"
              className="obs-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>مختبر المحاكاة</span>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <aside className="lg:col-span-3 lg:sticky lg:top-22 obs-card rounded-2xl p-4">
          <div className="text-xs font-semibold text-slate-100 mb-3 px-2">فصول النظرية</div>
          <nav className="space-y-0.5">
            {CHAPTERS.map((c) => (
              <a
                key={c.id}
                href={`#${c.id}`}
                className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-slate-400 hover:text-sky-300 hover:bg-white/[0.04] transition-colors"
              >
                <span dir="ltr" className="font-mono text-[11px] text-slate-500">{c.num}</span>
                <span>{c.title}</span>
              </a>
            ))}
          </nav>
        </aside>

        <div className="lg:col-span-9 space-y-10">
          <TwoBodyGeometrySvg />

          <section id="newtons-laws" className="scroll-mt-24 space-y-3 border-b border-white/[0.07] pb-8">
            <h2 className="text-xl font-bold text-slate-50">1. قوانين نيوتن للحركة</h2>
            <p className="text-sm text-slate-300 leading-[1.85]">
              في إطار مرجعي قصوري، يبقى الجسم المعزول على سرعته الثابتة ما لم تؤثر فيه قوة محصلة
              (القانون الأول). ترتبط القوة المحصلة بمعدل تغير الزخم الخطي (القانون الثاني)، وتكون القوى
              المتبادلة بين جسمين متساوية مقداراً ومتعاكسة اتجاهاً (القانون الثالث).
            </p>
            <MathTex block number="2.1" tex="\vec{F} = m\vec{a} = m\ddot{\vec{r}}, \qquad \vec{F}_{12} = -\vec{F}_{21}" />
          </section>

          <section id="gravitation" className="scroll-mt-24 space-y-3 border-b border-white/[0.07] pb-8">
            <h2 className="text-xl font-bold text-slate-50">2. قانون الجذب العام لنيوتن</h2>
            <p className="text-sm text-slate-300 leading-[1.85]">
              يتجاذب أي جسمين نقطيين على طول الخط الواصل بين مركزيهما بقوة تتناسب طردياً مع حاصل ضرب
              كتلتيهما وعكسياً مع مربع المسافة بينهما. وكونها قوة شعاعية مركزية فهي قوة محافظة.
            </p>
            <MathTex block number="2.2" tex="F = G\frac{m_1 m_2}{r^2}, \qquad G = 6.67430 \times 10^{-11}\ \text{m}^3\cdot\text{kg}^{-1}\cdot\text{s}^{-2}" />
          </section>

          <section id="two-body" className="scroll-mt-24 space-y-3 border-b border-white/[0.07] pb-8">
            <h2 className="text-xl font-bold text-slate-50">3. صياغة مشكلة الجسمين</h2>
            <p className="text-sm text-slate-300 leading-[1.85]">
              بتطبيق القانون الثاني لنيوتن وقانون الجذب العام على كل جسم، نحصل على نظام مقترن من
              معادلتين تفاضليتين من الرتبة الثانية يدمجهما محرك <span dir="ltr" className="font-mono text-sky-300">ORBITLAB</span> مباشرةً.
            </p>
            <MathTex block number="3.1" tex="m_1 \ddot{\vec{r}}_1 = -G m_1 m_2 \frac{\vec{r}_1 - \vec{r}_2}{\|\vec{r}_1 - \vec{r}_2\|^3}" />
            <MathTex block number="3.2" tex="m_2 \ddot{\vec{r}}_2 = +G m_1 m_2 \frac{\vec{r}_1 - \vec{r}_2}{\|\vec{r}_1 - \vec{r}_2\|^3}" />
          </section>

          <section id="center-of-mass" className="scroll-mt-24 space-y-3 border-b border-white/[0.07] pb-8">
            <h2 className="text-xl font-bold text-slate-50">4. مركز الكتلة (Barycenter)</h2>
            <p className="text-sm text-slate-300 leading-[1.85]">
              بجمع المعادلتين (3.1) و (3.2) تلغي القوتان الداخليتان بعضهما تماماً، مما يثبت أن تسارع
              مركز الكتلة <MathTex tex="\vec{R}" /> يساوي صفراً وأنه يتحرك بسرعة منتظمة ثابتة.
            </p>
            <MathTex block number="3.3" tex="\vec{R} = \frac{m_1 \vec{r}_1 + m_2 \vec{r}_2}{m_1 + m_2}, \qquad M\ddot{\vec{R}} = \vec{F}_{12} + \vec{F}_{21} = \vec{0}" />
          </section>

          <section id="relative-motion" className="scroll-mt-24 space-y-3 border-b border-white/[0.07] pb-8">
            <h2 className="text-xl font-bold text-slate-50">5. الحركة النسبية واستعادة المواقع</h2>
            <p className="text-sm text-slate-300 leading-[1.85]">
              وفق اصطلاح محرك الفيزياء، يعرّف المتجه النسبي من الجسم الثاني نحو الجسم الأول. وبمعرفة{' '}
              <MathTex tex="\vec{R}(t)" /> و <MathTex tex="\vec{r}(t)" /> يمكن استعادة الموقعين الأصليين
              بدقة تامة دون أي تقريب.
            </p>
            <MathTex block number="3.4" tex="\vec{r} = \vec{r}_1 - \vec{r}_2, \qquad \vec{v} = \vec{v}_1 - \vec{v}_2" />
            <MathTex block number="3.5" tex="\vec{r}_1 = \vec{R} + \frac{m_2}{M}\vec{r}, \qquad \vec{r}_2 = \vec{R} - \frac{m_1}{M}\vec{r}" />
          </section>

          <section id="reduced-mass" className="scroll-mt-24 space-y-4 border-b border-white/[0.07] pb-8">
            <h2 className="text-xl font-bold text-slate-50">6. الكتلة المختزلة</h2>
            <p className="text-sm text-slate-300 leading-[1.85]">
              الكتلة المختزلة <MathTex tex="\mu" /> هي الكتلة القصورية الفعالة في معادلة الحركة النسبية.
              تتميز بتماثلها عند تبديل الكتلتين، وبأنها دائماً أصغر منهما، ولا تتجاوز ربع الكتلة الكلية{' '}
              <MathTex tex="M/4" /> (وتبلغها عند تساوي الكتلتين).
            </p>
            <MathTex block number="3.6" tex="\frac{1}{\mu} = \frac{1}{m_1} + \frac{1}{m_2} \iff \mu = \frac{m_1 m_2}{m_1 + m_2}" />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs">
              <div className="obs-card rounded-xl p-4">
                <div className="text-amber-300 font-semibold mb-1.5">كتلتان متساويتان</div>
                <p className="text-slate-300 leading-relaxed">
                  عند <MathTex tex="m_1 = m_2 = m" /> تكون <MathTex tex="\mu = m/2" /> و <MathTex tex="\mu/M = 0.25" /> (الذروة).
                </p>
              </div>
              <div className="obs-card rounded-xl p-4">
                <div className="text-sky-300 font-semibold mb-1.5">نسبة متطرفة</div>
                <p className="text-slate-300 leading-relaxed">
                  عندما <MathTex tex="m_1 \gg m_2" /> تقترب <MathTex tex="\mu \to m_2" /> وينطبق مركز الكتلة تقريباً على <MathTex tex="m_1" />.
                </p>
              </div>
              <div className="obs-card rounded-xl p-4">
                <div className="text-teal-300 font-semibold mb-1.5">عتبة الخطأ 1%</div>
                <p className="text-slate-300 leading-relaxed">
                  ينخفض خطأ التقريب <MathTex tex="1 - \mu/m_2 \approx m_2/m_1" /> عن 1% عندما <MathTex tex="m_2/m_1 < 0.01" />.
                </p>
              </div>
            </div>
          </section>

          <section id="derivation" className="scroll-mt-24 space-y-4 border-b border-white/[0.07] pb-8">
            <h2 className="text-xl font-bold text-slate-50">7. الاشتقاق الرياضي خطوة بخطوة</h2>
            <div className="space-y-3">
              <div className="obs-card rounded-xl p-4 space-y-2">
                <div className="text-xs font-semibold text-sky-400">الخطوة 1 — تسارع كل جسم</div>
                <MathTex block tex="\ddot{\vec{r}}_1 = -\frac{G m_2}{r^3}\vec{r}, \qquad \ddot{\vec{r}}_2 = +\frac{G m_1}{r^3}\vec{r}" />
              </div>
              <div className="obs-card rounded-xl p-4 space-y-2">
                <div className="text-xs font-semibold text-sky-400">الخطوة 2 — طرح التسارعين لإيجاد التسارع النسبي</div>
                <MathTex block tex="\ddot{\vec{r}} = \ddot{\vec{r}}_1 - \ddot{\vec{r}}_2 = -\frac{G(m_1 + m_2)}{r^3}\vec{r}" />
              </div>
              <div className="obs-card rounded-xl p-4 space-y-2">
                <div className="text-xs font-semibold text-sky-400">الخطوة 3 — الضرب في الكتلة المختزلة μ = m₁m₂/(m₁ + m₂)</div>
                <MathTex block number="3.7" tex="\mu\,\ddot{\vec{r}} = -\frac{G m_1 m_2}{r^3}\vec{r} = \vec{F}(\vec{r})" />
              </div>
              <div className="obs-card rounded-xl p-4 space-y-1.5">
                <div className="text-xs font-semibold text-teal-300">الخطوة 4 — التفسير الفيزيائي</div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  المعادلة (3.7) مطابقة تماماً لقانون نيوتن الثاني لجسيم واحد كتلته{' '}
                  <MathTex tex="\mu" /> يدور حول مركز جذب ثابت كتلته <MathTex tex="M = m_1 + m_2" /> عند نقطة الأصل.
                </p>
              </div>
            </div>
          </section>

          <section id="orbital-mechanics" className="scroll-mt-24 space-y-4 border-b border-white/[0.07] pb-8">
            <h2 className="text-xl font-bold text-slate-50">8. الميكانيكا المدارية وتصنيف المخروطيات</h2>
            <p className="text-sm text-slate-300 leading-[1.85]">
              تحدد الطاقة المدارية النوعية <MathTex tex="\varepsilon" /> والزخم الزاوي النوعي{' '}
              <MathTex tex="h = x v_y - y v_x" /> قيمة اللامركزية <MathTex tex="e" /> وتصنف جميع
              المسارات النيوتونية إلى أحد القطوع المخروطية الأربعة.
            </p>
            <MathTex block number="4.1" tex="\varepsilon = \frac{v^2}{2} - \frac{G(m_1 + m_2)}{r}, \qquad e = \sqrt{1 + \frac{2\varepsilon h^2}{[G(m_1 + m_2)]^2}}" />
            <div className="obs-card rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right">
                  <thead className="bg-[#111d33] text-slate-200 border-b border-white/[0.08]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">نوع المدار</th>
                      <th className="py-3 px-4 font-semibold">اللامركزية (e)</th>
                      <th className="py-3 px-4 font-semibold">الطاقة النوعية (ε)</th>
                      <th className="py-3 px-4 font-semibold">نسبة السرعة v/v_circ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] text-slate-300">
                    <tr>
                      <td className="py-2.5 px-4 text-sky-300 font-semibold">دائري</td>
                      <td className="py-2.5 px-4 font-mono" dir="ltr">e = 0</td>
                      <td className="py-2.5 px-4 font-mono" dir="ltr">ε = −GM/(2r)</td>
                      <td className="py-2.5 px-4 font-mono" dir="ltr">1.000</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-4 text-teal-300 font-semibold">إهليلجي</td>
                      <td className="py-2.5 px-4 font-mono" dir="ltr">0 &lt; e &lt; 1</td>
                      <td className="py-2.5 px-4 font-mono" dir="ltr">ε &lt; 0</td>
                      <td className="py-2.5 px-4 font-mono" dir="ltr">0 &lt; v/v_circ &lt; √2 (≠ 1)</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-4 text-violet-300 font-semibold">مكافئ (إفلات)</td>
                      <td className="py-2.5 px-4 font-mono" dir="ltr">e = 1</td>
                      <td className="py-2.5 px-4 font-mono" dir="ltr">ε = 0</td>
                      <td className="py-2.5 px-4 font-mono" dir="ltr">√2 ≈ 1.414</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-4 text-amber-300 font-semibold">زائدي (عبور حر)</td>
                      <td className="py-2.5 px-4 font-mono" dir="ltr">e &gt; 1</td>
                      <td className="py-2.5 px-4 font-mono" dir="ltr">ε &gt; 0</td>
                      <td className="py-2.5 px-4 font-mono" dir="ltr">&gt; √2</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section id="conservation" className="scroll-mt-24 space-y-3 border-b border-white/[0.07] pb-8">
            <h2 className="text-xl font-bold text-slate-50">9. قوانين الحفظ والانحراف العددي</h2>
            <p className="text-sm text-slate-300 leading-[1.85]">
              في غياب القوى الخارجية، تُحفظ الطاقة الميكانيكية الكلية والزخم الزاوي تماماً، لذا يكشف
              الانحراف المقاس داخل <span dir="ltr" className="font-mono text-sky-300">ORBITLAB</span> مقدار خطأ التقطيع العددي لكل مكامل.
            </p>
            <p className="text-xs text-slate-400">
              تُكتب المعادلة (3.8) في إطار مركز الكتلة حيث <MathTex tex="\vec{V}_{\text{COM}} = \vec{0}" />؛ وفي أي إطار قصوري عام يُضاف حدّ حركة مركز الكتلة.
            </p>
            <MathTex block number="3.8" tex="E(t) = \frac{1}{2}\mu v^2 - \frac{G m_1 m_2}{r}, \qquad L_z(t) = \mu(x v_y - y v_x)" />
            <MathTex block number="3.9" tex="\Delta E_{\text{rel}} = \max_t \frac{|E(t) - E_0|}{|E_0|}, \qquad \Delta L_{\text{rel}} = \max_t \frac{|L_z(t) - L_0|}{|L_0|}" />
          </section>

          <section className="obs-card rounded-2xl p-6 space-y-3">
            <h3 className="text-lg font-semibold text-sky-300">مثال محلول: نظام الأرض والقمر المرجعي</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              باستخدام الثوابت المطابقة تماماً لمحرك الفيزياء (<MathTex tex="m_1 = 5.9722 \times 10^{24}\ \text{kg}" />،{' '}
              <MathTex tex="m_2 = 7.342 \times 10^{22}\ \text{kg}" />):
            </p>
            <MathTex block tex="\mu = \frac{(5.9722 \times 10^{24})(7.342 \times 10^{22})}{6.04562 \times 10^{24}} \approx 7.2528 \times 10^{22}\ \text{kg}" />
            <p className="text-xs text-slate-400">
              النسبة <MathTex tex="\mu / m_2 \approx 0.9879" /> (انخفاض قدره 1.21% مقارنة بافتراض ثبات الأرض).
              يمكنك التحقق عملياً عبر التجربتين 1 و 8.
            </p>
            <Link to="/experiments" className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 hover:text-sky-200 pt-1">
              <span>تشغيل التجربتين 1 و 8</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </Link>
          </section>

          <section className="space-y-3">
            <h3 className="text-lg font-bold text-slate-50">قاموس الرموز والوحدات</h3>
            <div className="obs-card rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right">
                  <thead className="bg-[#111d33] text-slate-200 border-b border-white/[0.08]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">الرمز</th>
                      <th className="py-3 px-4 font-semibold">الدلالة الفيزيائية</th>
                      <th className="py-3 px-4 font-semibold">وحدة SI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] text-slate-300">
                    {NOMENCLATURE.map((row) => (
                      <tr key={row.sym}>
                        <td className="py-2.5 px-4"><MathTex tex={row.sym} /></td>
                        <td className="py-2.5 px-4">{row.desc}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-400" dir="ltr">{row.unit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
