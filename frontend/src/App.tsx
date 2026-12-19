import { Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { Shell } from './components/layout/Shell';
import Home from './pages/Home';
import Theory from './pages/Theory';
import Calculator from './pages/Calculator';
import SimulationLab from './pages/SimulationLab';
import ModelComparison from './pages/ModelComparison';
import Experiments from './pages/Experiments';
import Analysis from './pages/Analysis';
import Documentation from './pages/Documentation';

export default function App() {
  return (
    <Shell>
      <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="theory" element={<Theory />} />
          <Route path="calculator" element={<Calculator />} />
          <Route path="simulation" element={<SimulationLab />} />
          <Route path="compare" element={<ModelComparison />} />
          <Route path="experiments" element={<Experiments />} />
          <Route path="analysis" element={<Analysis />} />
          <Route path="documentation" element={<Documentation />} />
        </Routes>
      </Suspense>
    </Shell>
  );
}
