import { FileText, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SectionHeading } from '../components/UiPrimitives';
import { SOLVER_META, SOLVER_ORDER_IDS } from '../lib/metadata';

const API_ENDPOINTS = [
  { method: 'GET', path: '/api/health', desc: 'فحص حالة الخدمة ومعلومات محرك الفيزياء النشط.' },
  { method: 'GET', path: '/api/constants', desc: 'إرجاع ثابت الجذب العام G والكتل المرجعية والوحدات والمكاملات.' },
  { method: 'GET', path: '/api/presets', desc: 'جلب الأنظمة المدارية الجاهزة الثمانية مع شروطها الابتدائية.' },
  { method: 'POST', path: '/api/calculator/reduced-mass', desc: 'حساب M و μ والنسب وخطوات الحل الخمس بوحدات SI.' },
  { method: 'POST', path: '/api/simulation/two-body', desc: 'تكامل معادلات نيوتن المقترنة للجسمين معاً.' },
  { method: 'POST', path: '/api/simulation/reduced-mass', desc: 'تكامل معادلة الجسم الواحد المكافئة بكتلة مختزلة μ.' },
  { method: 'POST', path: '/api/simulation/preset', desc: 'تشغيل سيناريو جاهز بكلا النموذجين وإرجاع المسارات والعناصر المدارية.' },
  { method: 'POST', path: '/api/simulation/compare', desc: 'مقارنة الحركة النسبية الأصلية بنموذج الكتلة المختزلة (جاهز أو مخصص).' },
  { method: 'GET', path: '/api/experiments', desc: 'جلب فهرس التجارب العلمية الثماني.' },
  { method: 'POST', path: '/api/experiments/:id/run', desc: 'تنفيذ أي تجربة بالمعاملات الافتراضية أو المخصصة.' },
  { method: 'GET', path: '/api/audit/run', desc: 'تشغيل حزمة التدقيق العلمي الشامل (80 فحصاً واختباراً فيزيائياً وتحليلياً واختبارات التصادم).' },
];

export default function Documentation() {
  return (
    <div className="max-w-[1440px] mx-auto px-5 md:px-8 py-10 md:py-12 space-y-8">
      <SectionHeading
        eyebrow="دليل المستخدم والمرجع التقني"
        title="التوثيق"
        description="دليل تشغيلي كامل يشرح البدء السريع، الحاسبة، المحاكاة، مقارنة النموذجين، التجارب الثماني، الطرق العددية، الافتراضات الفيزيائية، وحل المشاكل."
        actions={
          <a
            href="/research/ORBITLAB_Research_Report.pdf"
            target="_blank"
            rel="noreferrer"
            className="obs-btn-gold inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap"
          >
            <FileText className="w-4 h-4" />
            <span>فتح التقرير البحثي (PDF)</span>
          </a>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="obs-card rounded-2xl p-6 space-y-2.5">
          <h2 className="text-base font-semibold text-slate-50">1. البدء السريع</h2>
          <p className="text-xs md:text-sm text-slate-300 leading-[1.85]">
            لا حاجة لتسجيل حساب. افتح <strong>المحاكاة</strong> لاختيار أحد الأنظمة الثمانية الجاهزة،
            أو ادخل <strong>الحاسبة</strong> لاختبار كتل مخصصة. راقب مؤشر الاتصال في الشريط العلوي للتأكد
            من جاهزية محرك الفيزياء.
          </p>
        </section>

        <section className="obs-card rounded-2xl p-6 space-y-2.5">
          <h2 className="text-base font-semibold text-slate-50">2. استخدام الحاسبة</h2>
          <p className="text-xs md:text-sm text-slate-300 leading-[1.85]">
            أدخل قيماً موجبة لـ <span dir="ltr" className="font-mono">m₁</span> و{' '}
            <span dir="ltr" className="font-mono">m₂</span> بأي وحدة متاحة، ثم اضغط{' '}
            <strong>احسب الكتلة المختزلة</strong>. يمكنك استعراض خطوات الحل التفصيلية وتصدير النتائج
            بصيغتي CSV و JSON.
          </p>
        </section>

        <section className="obs-card rounded-2xl p-6 space-y-2.5">
          <h2 className="text-base font-semibold text-slate-50">3. تشغيل المحاكاة والتصادمات</h2>
          <p className="text-xs md:text-sm text-slate-300 leading-[1.85]">
            عدّل الكتل والمواقع والسرعات الابتدائية وزمن المحاكاة وخطوة الزمن <span dir="ltr" className="font-mono">Δt</span>{' '}
            وثابت <span dir="ltr" className="font-mono">G</span> ونصف قطر التصادم الفيزيائي الاختياري. بدّل بين العرض ثلاثي الأبعاد والمخطط ثنائي الأبعاد الدقيق، أو استورد سيناريو JSON مسبقاً وتحكم عبر أزرار التشغيل والإيقاف وإعادة الضبط والمسح.
          </p>
        </section>

        <section className="obs-card rounded-2xl p-6 space-y-2.5">
          <h2 className="text-base font-semibold text-slate-50">4. مقارنة النموذجين</h2>
          <p className="text-xs md:text-sm text-slate-300 leading-[1.85]">
            في صفحة <strong>المقارنة</strong> يُدمج نموذج الجسمين الكامل ونموذج الكتلة المختزلة من الشروط
            النسبية ذاتها ويُستوفَيان على شبكة زمنية مشتركة لحساب <span dir="ltr" className="font-mono">Δr(t)</span>{' '}
            و <span dir="ltr" className="font-mono">Δv(t)</span>.
          </p>
        </section>

        <section className="obs-card rounded-2xl p-6 space-y-2.5">
          <h2 className="text-base font-semibold text-slate-50">5. تشغيل التجارب الثماني</h2>
          <p className="text-xs md:text-sm text-slate-300 leading-[1.85]">
            اختر أي تجربة من القائمة، عدّل معاملات المسح إن رغبت، واضغط <strong>تشغيل التجربة</strong>.
            يدعم كل قسم التصدير بصيغ CSV و JSON ورسوم PNG وملخص PDF قابل للطباعة.
          </p>
        </section>

        <section className="obs-card rounded-2xl p-6 space-y-2.5">
          <h2 className="text-base font-semibold text-slate-50">6. قراءة وفهم النتائج</h2>
          <p className="text-xs md:text-sm text-slate-300 leading-[1.85]">
            في النظام النيوتوني المعزول تبقى الطاقة <span dir="ltr" className="font-mono">E</span> والزخم الزاوي{' '}
            <span dir="ltr" className="font-mono">L_z</span> ثابتين ويكون <span dir="ltr" className="font-mono">Δr(t)=0</span>.
            أي قيمة ضئيلة غير صفرية تعود إلى التقطيع العددي ودقة الفاصلة العائمة.
          </p>
        </section>
      </div>

      <section className="space-y-4">
        <h2 className="text-lg font-bold text-slate-50">7. طرق التكامل العددي</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SOLVER_ORDER_IDS.map((id) => (
            <div key={id} className="obs-card rounded-2xl p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold" style={{ color: SOLVER_META[id].color }}>
                  {SOLVER_META[id].name}
                </h3>
                <span dir="ltr" className="font-mono text-xs text-slate-400">{SOLVER_META[id].order}</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{SOLVER_META[id].summary}</p>
              <p className="text-[11.5px] text-slate-400 leading-relaxed">
                <strong className="text-slate-200">المحددات:</strong> {SOLVER_META[id].limitations}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="obs-card rounded-2xl p-6 space-y-2.5">
          <h2 className="text-base font-semibold text-slate-50">8. الافتراضات الفيزيائية وحدود النطاق</h2>
          <ul className="space-y-1.5 text-xs md:text-sm text-slate-300 list-disc list-inside leading-relaxed">
            <li>نظام معزول من جسمين فقط دون جسم ثالث (<span dir="ltr" className="font-mono">UNSUPPORTED</span> لثلاثة أجسام) أو قوى نسبية.</li>
            <li>كتل نقطية أو كروية متماثلة، مع كشف دقيق لسطح التصادم عند ضبط <span dir="ltr" className="font-mono">collisionRadius</span> أو نصفي قطري الجسمين.</li>
            <li>الحسابات بوحدات SI الدولية في مستوٍ ثنائي الأبعاد وتُعرض ثلاثياً وثنائياً.</li>
            <li>اصطلاح الإشارة مطابق للباك اند تماماً: <span dir="ltr" className="font-mono">r = r₁ − r₂</span>.</li>
          </ul>
        </div>

        <div className="obs-card rounded-2xl p-6 space-y-2.5">
          <h2 className="text-base font-semibold text-slate-50">9. استكشاف الأخطاء وحلها</h2>
          <ul className="space-y-1.5 text-xs md:text-sm text-slate-300 list-disc list-inside leading-relaxed">
            <li><strong>خطأ عدد الخطوات:</strong> حافظ على النسبة بين 20 و 400,000 خطوة زمنية.</li>
            <li><strong>تطابق الموقعين أو التصادم:</strong> تأكد من مسافة ابتدائية أكبر من نصف قطر التصادم إن كان مضبوطاً.</li>
            <li><strong>تعذر WebGL:</strong> بدّل مباشرةً إلى <strong>مخطط 2D</strong> لعرض المسارات الدقيقة.</li>
            <li><strong>انحراف Euler:</strong> استخدم RK4 أو Verlet أو Leapfrog أو DOP853 للمدارات المقيدة.</li>
          </ul>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-lg font-bold text-slate-50">مرجع واجهة برمجة المحرك (REST API)</h2>
          <div className="flex items-center gap-4">
            <Link to="/verification" className="inline-flex items-center gap-1 text-xs font-semibold text-teal-300 hover:text-teal-200">
              <span>لوحة التحقق العلمي (QA)</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </Link>
            <Link to="/simulation" className="inline-flex items-center gap-1 text-xs font-semibold text-sky-300 hover:text-sky-200">
              <span>التجربة في المحاكاة</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
        <div className="obs-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right">
              <thead className="bg-[#111d33] text-slate-200 border-b border-white/[0.08]">
                <tr>
                  <th className="py-3 px-4 font-semibold">الطريقة</th>
                  <th className="py-3 px-4 font-semibold">المسار</th>
                  <th className="py-3 px-4 font-semibold">الوظيفة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] text-slate-300">
                {API_ENDPOINTS.map((ep) => (
                  <tr key={ep.path}>
                    <td className="py-2.5 px-4 font-mono" dir="ltr">
                      <span className={ep.method === 'POST' ? 'text-amber-300' : 'text-teal-300'}>
                        {ep.method}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-100" dir="ltr">{ep.path}</td>
                    <td className="py-2.5 px-4 text-slate-300">{ep.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
