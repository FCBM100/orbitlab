import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardTitle, CardDescription } from '../components/ui/card';
import { SectionHeading } from '../components/ui/primitives';
import { Separator } from '../components/ui/separator';
import { Alert } from '../components/ui/primitives';
import { runPresetSimulation, fetchPresets, type Fetched, type Preset, type SimulationResult } from '../lib/api';
import { Activity, ShieldCheck } from 'lucide-react';

const SOLVERS: { id: string; label: string }[] = [
  { id: 'euler', label: 'Explicit Euler' },
  { id: 'verlet', label: 'Velocity Verlet' },
  { id: 'rk4', label: 'Runge–Kutta 4' },
  { id: 'dop853', label: 'DOP853 (adaptive)' },
];

export default function Analysis() {
  const navigate = useNavigate();
  const [presets, setPresets] = useState<Preset[]>([]);
  const [rows, setRows] = useState<
    { solver: string; label: string; energyDrift: number | null; angularDrift: number | null; runtime: number }[]
  >([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rerun, setRerun] = useState(0);

  useEffect(() => {
    (async () => {
      try {
        const p = await fetchPresets();
        setPresets(p.data);
      } catch {
        /* demo fallback handled by api */
      }
    })();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const runAll = async () => {
      if (presets.length === 0) return;
      setLoading(true);
      setError(null);
      const results: typeof rows = [];
      for (const s of SOLVERS) {
        try {
          const data = (await runPresetSimulation(presets[0].id, { solver: s.id as any })) as Fetched<SimulationResult>;
          results.push({
            solver: s.id,
            label: s.label,
            energyDrift: data.data.energyDrift ?? null,
            angularDrift: data.data.angularMomentumDrift ?? null,
            runtime: data.data.runtimeMs,
          });
        } catch (err: unknown) {
          results.push({
            solver: s.id,
            label: s.label,
            energyDrift: null,
            angularDrift: null,
            runtime: 0,
          });
        }
      }
      if (!cancelled) {
        setRows(results);
        setLoading(false);
      }
    };
    runAll();
    return () => {
      cancelled = true;
    };
  }, [presets, rerun]);

  const driftClass = (v: number | null) => {
    if (v === null) return 'text-muted';
    return Math.abs(v) < 1e-6 ? 'text-com' : 'text-warn';
  };

  return (
    <div className="space-y-8">
      <SectionHeading
        eyebrow="Analysis console"
        title="Conservation, accuracy & sensitivity"
        description="Aggregated verification of conservation laws, integrator accuracy and mass-ratio behaviour. All figures are engine-computed."
      />
      <Separator />

      <div className="grid gap-6 md:grid-cols-12">
        {/* Solver accuracy comparison */}
        <div className="md:col-span-8 space-y-6">
          <Card className="p-5 reveal">
            <CardContent className="p-0 pt-1">
              <div className="flex items-center justify-between mb-3">
                <CardTitle className="text-[15px]">Solver accuracy comparison</CardTitle>
                <Button variant="outline" size="sm" onClick={() => setRerun((r) => r + 1)} disabled={loading}>
                  <Activity size={14} className="mr-1" animate-spin={loading} /> Re-run
                </Button>
              </div>
              <CardDescription className="mt-1 text-[12.5px] text-muted">
                Runs the default preset with each integrator and reports energy/angular-momentum drift
                and wall-clock runtime. Lower drift = higher fidelity.
              </CardDescription>
              {loading ? (
                <div className="mt-4 h-40 flex flex-col items-center justify-center rounded-[16px] border border-dashed border-line bg-panel-2/50 text-muted">
                  <Activity size={26} className="mb-2 animate-spin" />
                  <div className="text-[13px]">Running all integrators…</div>
                </div>
              ) : error ? (
                <Alert tone="danger" title="Analysis error">{error}</Alert>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-[12.5px] border-collapse">
                    <thead>
                      <tr className="border-b border-line text-left">
                        <th className="pb-3 pr-3 text-faint font-medium text-[11px] uppercase tracking-[0.1em]">Integrator</th>
                        <th className="pb-3 pr-3 text-faint font-medium text-[11px] uppercase tracking-[0.1em] text-right">Energy drift</th>
                        <th className="pb-3 pr-3 text-faint font-medium text-[11px] uppercase tracking-[0.1em] text-right">Ang. momentum drift</th>
                        <th className="pb-3 pr-3 text-faint font-medium text-[11px] uppercase tracking-[0.1em] text-right">Runtime</th>
                        <th className="pb-3 pr-3 text-faint font-medium text-[11px] uppercase tracking-[0.1em] text-right">Verdict</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.solver} className="border-b border-line/60 hover:bg-panel-2/40">
                          <td className="py-3 pr-3 text-ink font-medium">{r.label}</td>
                          <td className="py-3 pr-3 text-right font-mono text-[12px]">
                            <span className={driftClass(r.energyDrift)}>{r.energyDrift === null ? '—' : r.energyDrift.toExponential(2)}</span>
                          </td>
                          <td className="py-3 pr-3 text-right font-mono text-[12px]">
                            <span className={driftClass(r.angularDrift)}>{r.angularDrift === null ? '—' : r.angularDrift.toExponential(2)}</span>
                          </td>
                          <td className="py-3 pr-3 text-right font-mono text-[12px] text-ink-soft">{r.runtime.toFixed(1)} ms</td>
                          <td className="py-3 pr-3 text-right">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium ${
                              r.energyDrift !== null && Math.abs(r.energyDrift) < 1e-6
                                ? 'border border-com/30 bg-com/10 text-com'
                                : 'border border-line bg-transparent text-muted'
                            }`}>
                              {r.energyDrift !== null && Math.abs(r.energyDrift) < 1e-6 ? 'Stable' : 'Drifting'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Reference panels */}
        <div className="md:col-span-4 space-y-6">
          <Card className="p-5 reveal">
            <CardContent className="p-0 pt-1">
              <CardTitle className="text-[15px]">Conservation laws</CardTitle>
              <CardDescription className="mt-1 text-[12.5px] text-muted leading-relaxed">
                In an isolated two-body system, mechanical energy and total angular momentum are constant.
                Numerical drift measured by the engine quantifies integrator error — not physics.
              </CardDescription>
              <div className="mt-4 space-y-3">
                <div className="flex items-start gap-3">
                  <ShieldCheck size={16} className="mt-1 text-com shrink-0" />
                  <div>
                    <div className="text-[12.5px] font-medium text-ink">Mechanical energy</div>
                    <div className="text-[11.5px] text-muted">E = ½μ‖ṙ‖² − Gm₁m₂/r</div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <ShieldCheck size={16} className="mt-1 text-com shrink-0" />
                  <div>
                    <div className="text-[12.5px] font-medium text-ink">Angular momentum</div>
                    <div className="text-[11.5px] text-muted">L = μ(r × ṙ)</div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <ShieldCheck size={16} className="mt-1 text-com shrink-0" />
                  <div>
                    <div className="text-[12.5px] font-medium text-ink">Centre of mass</div>
                    <div className="text-[11.5px] text-muted">Moves at constant velocity</div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="p-5">
            <CardContent className="p-0 pt-1">
              <CardTitle className="text-[15px]">Mass-ratio sensitivity</CardTitle>
              <CardDescription className="mt-1 text-[12.5px] text-muted leading-relaxed">
                The reduced mass μ = m₁m₂/(m₁+m₂) peaks at M/4 for equal masses. As one body dominates,
                μ approaches the lighter mass and the system tends toward a fixed-centre one-body problem.
              </CardDescription>
              <div className="mt-4">
                <Button variant="outline" size="sm" onClick={(e) => { e.preventDefault(); navigate('/calculator'); }}>
                  Open reduced-mass calculator
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
