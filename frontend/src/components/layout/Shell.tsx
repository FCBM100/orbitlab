import * as React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Nav } from './Nav';
import { ActivityDot } from './ActivityDot';
const ROUTES: { path: string; label: string }[] = [
  { path: '/', label: 'Laboratory' },
  { path: '/theory', label: 'Theory' },
  { path: '/calculator', label: 'Reduced Mass' },
  { path: '/simulation', label: 'Simulation Lab' },
  { path: '/compare', label: 'Model Comparison' },
  { path: '/experiments', label: 'Experiments' },
  { path: '/analysis', label: 'Analysis' },
  { path: '/documentation', label: 'Documentation' },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const activePath = location.pathname;

  return (
    <div className="flex min-h-[100dvh]">
      <aside className="relative z-20 flex-none w-[260px] flex-shrink-0 border-r border-line bg-panel">
        <Nav routes={ROUTES} activePath={activePath} />
      </aside>
      <main className="flex-1 relative min-w-0 overflow-x-clip">
        <div className="sticky top-0 z-10 border-b border-line bg-canvas/80 backdrop-blur-sm">
          <ActivityDot label={activePath === '/' ? 'Orbiting' : 'Online'} />
        </div>
        <div className="min-h-[calc(100dvh-48px)] px-6 sm:px-8 lg:px-10 py-8">
          <Outlet context={children} />
        </div>
      </main>
    </div>
  );
}

export default Shell;
