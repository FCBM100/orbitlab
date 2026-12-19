import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Shell } from './components/Shell';
import Home from './pages/Home';
import Theory from './pages/Theory';
import Calculator from './pages/Calculator';
import SimulationLab from './pages/SimulationLab';
import ModelComparison from './pages/ModelComparison';
import Experiments from './pages/Experiments';
import Analysis from './pages/Analysis';
import Documentation from './pages/Documentation';
import Verification from './pages/Verification';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <Shell>
      <ScrollToTop />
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
    </Shell>
  );
}
