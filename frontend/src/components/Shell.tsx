import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, X, FileText, ArrowUpLeft } from 'lucide-react';
import { fetchHealth, getEngineSource, subscribeEngineSource, type EngineSource } from '../lib/api';
import { cn } from '../lib/utils';

const NAV_LINKS = [
  { to: '/', label: 'الرئيسية', end: true },
  { to: '/theory', label: 'النظرية' },
  { to: '/calculator', label: 'الحاسبة' },
  { to: '/simulation', label: 'المحاكاة' },
  { to: '/compare', label: 'المقارنة' },
  { to: '/experiments', label: 'التجارب' },
  { to: '/analysis', label: 'التحليل' },
  { to: '/verification', label: 'التحقق' },
  { to: '/documentation', label: 'التوثيق' },
];

function OrbitMark() {
  return (
    <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true" className="shrink-0">
      <ellipse
        cx="14"
        cy="14"
        rx="11.5"
        ry="5.5"
        transform="rotate(-24 14 14)"
        stroke="#38bdf8"
        strokeWidth="1.6"
        strokeOpacity="0.95"
      />
      <ellipse
        cx="14"
        cy="14"
        rx="11.5"
        ry="5.5"
        transform="rotate(32 14 14)"
        stroke="#f5b841"
        strokeWidth="1.25"
        strokeOpacity="0.78"
      />
      <circle cx="14" cy="14" r="2.8" fill="#f5b841" />
      <circle cx="22.8" cy="10.2" r="1.9" fill="#38bdf8" />
    </svg>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [engineSource, setEngineSource] = useState<EngineSource>(() => getEngineSource());
  const { pathname } = useLocation();
  const isSimPage = pathname === '/simulation';

  useEffect(() => {
    const unsub = subscribeEngineSource(setEngineSource);
    fetchHealth().catch(() => {});
    return unsub;
  }, []);

  return (
    <div className="min-h-screen flex flex-col text-slate-100">
      <header className="no-print sticky top-0 z-40 h-16 border-b border-white/[0.08] bg-[#05080f]/94">
        <div className="h-full max-w-[1440px] mx-auto px-4 md:px-6 lg:px-8 flex items-center justify-between gap-4">
          <Link
            to="/"
            onClick={() => setMenuOpen(false)}
            className="inline-flex items-center gap-2.5 shrink-0 whitespace-nowrap"
          >
            <OrbitMark />
            <span dir="ltr" className="font-mono font-semibold text-[15px] tracking-[0.16em] text-slate-50">
              ORBITLAB
            </span>
          </Link>

          <nav aria-label="التنقل الرئيسي" className="hidden lg:flex items-center gap-3.5 xl:gap-5 shrink-0">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'whitespace-nowrap shrink-0 text-[13px] font-medium transition-colors py-1 relative',
                    isActive ? 'text-sky-300' : 'text-slate-300 hover:text-white',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span>{item.label}</span>
                    {isActive && (
                      <span className="absolute inset-x-0 -bottom-[21px] h-[2px] rounded-full bg-gradient-to-r from-sky-400 to-amber-300" />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <span
              className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-white/[0.09] bg-[#0a1220] text-[11px] font-medium text-slate-300 whitespace-nowrap"
              title="جميع الحسابات تتم بوحدات النظام الدولي (SI)"
            >
              <span
                className={cn(
                  'w-1.5 h-1.5 rounded-full',
                  engineSource === 'remote'
                    ? 'bg-teal-400'
                    : engineSource === 'local'
                      ? 'bg-sky-400'
                      : 'bg-slate-400',
                )}
              />
              <span>
                {engineSource === 'remote'
                  ? 'المحرك متصل · SI'
                  : engineSource === 'local'
                    ? 'المحرك المدمج · SI'
                    : 'وحدات SI'}
              </span>
            </span>

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={menuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-white/[0.12] text-slate-200 hover:bg-white/[0.06] cursor-pointer"
            >
              {menuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="lg:hidden border-t border-white/[0.08] bg-[#080f1c] px-4 py-3 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap text-center',
                    isActive
                      ? 'bg-sky-400/15 text-sky-300 border border-sky-400/35'
                      : 'text-slate-300 hover:bg-white/[0.04] hover:text-white border border-transparent',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {!isSimPage && (
        <footer className="no-print border-t border-white/[0.07] bg-[#04070d] mt-16">
          <div className="max-w-[1440px] mx-auto px-5 md:px-8 py-11">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
              <div className="md:col-span-5">
                <div className="flex items-center gap-2.5">
                  <OrbitMark />
                  <span dir="ltr" className="font-mono font-semibold text-sm tracking-[0.16em] text-slate-100">
                    ORBITLAB
                  </span>
                </div>
                <p className="text-xs md:text-[13px] text-slate-400 mt-3 max-w-md leading-relaxed">
                  المختبر الحاسوبي التفاعلي لفيزياء مشكلة الجسمين: محاكاة نيوتونية حقيقية، حاسبة
                  الكتلة المختزلة، المقارنة التحليلية بين النموذجين، وثماني تجارب عددية قابلة لإعادة
                  التشغيل والتصدير.
                </p>
              </div>

              <div className="md:col-span-4 space-y-2.5">
                <div className="text-xs font-semibold text-slate-200">أقسام المختبر</div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-slate-400">
                  {NAV_LINKS.map((item) => (
                    <Link key={item.to} to={item.to} className="hover:text-sky-300 transition-colors">
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>

              <div className="md:col-span-3 space-y-2.5">
                <div className="text-xs font-semibold text-slate-200">المخرجات البحثية</div>
                <div className="flex flex-col gap-2 text-xs text-slate-400">
                  <a
                    href="/research/ORBITLAB_Research_Report.pdf"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 hover:text-sky-300 transition-colors w-fit"
                  >
                    <FileText className="w-3.5 h-3.5 text-amber-300/90" />
                    <span>التقرير البحثي الكامل (PDF)</span>
                    <ArrowUpLeft className="w-3 h-3" />
                  </a>
                  <Link to="/documentation" className="hover:text-sky-300 transition-colors w-fit">
                    الدليل التقني للمنصة
                  </Link>
                </div>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-3 text-[11.5px] text-slate-500">
              <span>تُنفّذ جميع الحسابات بالتكامل العددي المباشر بوحدات SI الدولية (m, kg, s).</span>
              <span dir="ltr" className="font-mono">ORBITLAB · Computational Two-Body Physics Laboratory</span>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
