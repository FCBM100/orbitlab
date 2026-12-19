import * as React from 'react';
import { NavLink } from 'react-router-dom';
import { Compass, Rocket, Plus, LayoutDashboard, FileText, Home, Cpu } from 'lucide-react';
import { cn } from '../../lib/utils';

const ICONS: Record<string, React.ElementType> = {
  '/': Home,
  '/theory': Cpu,
  '/calculator': Rocket,
  '/simulation': Compass,
  '/compare': LayoutDashboard,
  '/experiments': Plus,
  '/analysis': Compass,
  '/documentation': FileText,
};

export function Nav({ routes, activePath }: { routes: { path: string; label: string }[]; activePath: string }) {
  return (
    <nav className="flex h-full flex-col pt-6 pb-8 px-4 space-y-1">
      <div className="flex items-center gap-2.5 px-2 mb-8">
        <div className="size-8 rounded-[10px] bg-accent/10 border border-accent/20 flex items-center justify-center">
          <span className="text-[10px] font-bold tracking-tighter text-accent">O</span>
        </div>
        <div>
          <div className="text-[13px] font-semibold text-ink tracking-tight">ORBITLAB</div>
          <div className="text-[10.5px] text-faint uppercase tracking-wider">Two-Body Laboratory</div>
        </div>
      </div>

      <div className="px-2 space-y-0.5">
        {routes.map((route) => {
          const Icon = ICONS[route.path];
          const isActive = activePath === route.path || (route.path !== '/' && activePath.startsWith(route.path));
          return (
            <NavLink
              key={route.path}
              to={route.path}
              className={({ isActive: active }) => {
                const base =
                  'relative flex items-center gap-3 rounded-[12px] px-3.5 py-2.5 text-[13px] font-medium transition-colors group';
                if (active || isActive) {
                  return cn(
                    base,
                    'bg-accent-soft border border-accent/25 text-accent shadow-[0_0_0_1px_rgba(217,119,6,0.35)]',
                  );
                }
                return cn(base, 'text-muted hover:text-ink-soft hover:bg-panel-2/50');
              }}
            >
              <Icon className="size-4 shrink-0" />
              {route.label}
            </NavLink>
          );
        })}
      </div>

      <div className="mt-auto px-2 pt-4 border-t border-line/40">
        <div className="flex items-center gap-2.5 text-[11px] text-faint">
          <span className="relative flex h-2 w-2 rounded-full bg-muted after:absolute after:inset-[-2px] after:rounded-full after:border after:border-accent after:animate-pulse" aria-hidden />
          Engine ready
        </div>
      </div>
    </nav>
  );
}
