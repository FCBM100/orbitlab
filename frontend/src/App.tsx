import { Suspense, lazy, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Shell } from './components/Shell';
import { LoadingState } from './components/UiPrimitives';
import Home from './pages/Home';

const Theory = lazy(() => import('./pages/Theory'));
const Calculator = lazy(() => import('./pages/Calculator'));
const SimulationLab = lazy(() => import('./pages/SimulationLab'));
const ModelComparison = lazy(() => import('./pages/ModelComparison'));
const Experiments = lazy(() => import('./pages/Experiments'));
const Analysis = lazy(() => import('./pages/Analysis'));
const Verification = lazy(() => import('./pages/Verification'));
const Documentation = lazy(() => import('./pages/Documentation'));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
}

function PageFallback() {
  return (
    <div className="max-w-[1440px] mx-auto px-5 md:px-8 py-12">
      <LoadingState label="جارٍ تحميل الوحدة العلمية..." />
    </div>
  );
}

export default function App() {
  return (
    <Shell>
      <ScrollToTop />
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/theory" element={<Theory />} />
          <Route path="/calculator" element={<Calculator />} />
          <Route path="/simulation" element={<SimulationLab />} />
          <Route path="/compare" element={<ModelComparison />} />
          <Route path="/experiments" element={<Experiments />} />
          <Route path="/analysis" element={<Analysis />} />
          <Route path="/verification" element={<Verification />} />
          <Route path="/documentation" element={<Documentation />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </Shell>
  );
}
