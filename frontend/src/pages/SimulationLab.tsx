import * as React from 'react';
import { useState, useEffect, useRef, useCallback } from 'react';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardTitle, CardDescription } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Stat } from '../components/ui/stat';
import { SectionHeading } from '../components/ui/primitives';
import { Separator } from '../components/ui/separator';
import { Alert } from '../components/ui/primitives';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/radix';
import { OrbitLab } from '../components/three/OrbitLab';
import {
  runPresetSimulation,
  fetchPresets,
  type Fetched,
  type Preset,
  type SimulationResult,
  type SimulationRequestPayload,
} from '../lib/api';
import { Play, Pause, RefreshCw, Clock, RotateCcw } from 'lucide-react';

const SOLVERS: { id: string; label: string }[] = [
  { id: 'euler', label: 'Explicit Euler' },
  { id: 'verlet', label: 'Velocity Verlet' },
  { id: 'rk4', label: 'Runge–Kutta 4' },
  { id: 'dop853', label: 'DOP853 (adaptive)' },
];

const DEFAULTS: SimulationRequestPayload = {
  m1: 5.972e24,
  m2: 7.348e22,
  r1: [0, 0],
  r2: [3.844e8, 0],
  v1: [0, 0],
  v2: [0, 1022],
  totalTime: 86400 * 7,
  dt: 60,
  solver: 'rk4',
  G: 6.6743e-11,
};

export default function SimulationLab() {
  const [presets, setPresets] = useState<Preset[]>([]);
  const [selectedPreset, setSelectedPreset] = useState<Preset | null>(null);
  const [config, setConfig] = useState<SimulationRequestPayload>({ ...DEFAULTS });
  const [result, setResult] = useState<Fetched<SimulationResult> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [tab, setTab] = useState<'orbit' | 'data' | 'export'>('orbit');

  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);

  useEffect(() => {
    (async () => {
      try {
        const p = await fetchPresets();
        setPresets(p.data);
        if (p.data.length) setSelectedPreset(p.data[0]);
      } catch {
        /* offline handled by demo fallback inside api */
      }
    })();
  }, []);

  useEffect(() => {
    if (selectedPreset) {
      setConfig({
        m1: selectedPreset.m1,
        m2: selectedPreset.m2,
        r1: [...selectedPreset.r1],
        r2: [...selectedPreset.r2],
        v1: [...selectedPreset.v1],
        v2: [...selectedPreset.v2],
        totalTime: selectedPreset.totalTime,
        dt: selectedPreset.dt,
        solver: selectedPreset.solver,
        G: selectedPreset.G,
      });
      setResult(null);
      setError(null);
      setProgress(0);
      setPlaying(false);
    }
  }, [selectedPreset]);

  // Animation loop for playback scrubbing
  useEffect(() => {
    if (!playing || !result) return;
    startTimeRef.current = startTimeRef.current || performance.now();
    const tick = () => {
      if (!playing) return;
      const elapsed = (performance.now() - startTimeRef.current) / 1000;
      const duration = result.data.config.totalTime;
      let p = Math.min(elapsed / duration, 1);
      setProgress(p);
      if (p >= 1) {
        setPlaying(false);
        setProgress(1);
      } else {
        rafRef.current = requestAnimationFrame(tick);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [playing, result]);

  const run = async (usePreset: boolean) => {
    setError(null);
    setResult(null);
    setLoading(true);
    setProgress(0);
    setPlaying(false);
    startTimeRef.current = 0;
    try {
      let data: Fetched<SimulationResult>;
      if (usePreset && selectedPreset) {
        data = await runPresetSimulation(selectedPreset.id, {
          solver: config.solver,
        });
      } else {
        data = await runCustom(config);
      }
      setResult(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      setLoading(false);
    }
  };

  const runCustom = useCallback(
    async (payload: SimulationRequestPayload): Promise<Fetched<SimulationResult>> => {
      const resp = await fetch('/api/simulation/two-body', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(30000),
      });
      if (!resp.ok) throw new Error(`Request failed with status ${resp.status}`);
      return { data: (await resp.json()) as SimulationResult, offline: false };
    },
    [],
  );

  const handleNumber = (key: keyof SimulationRequestPayload) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = parseFloat(e.target.value);
    setConfig((prev) => ({ ...prev, [key]: Number.isFinite(v) ? v : prev[key] }));
  };

  const handleVec = (key: 'r1' | 'r2' | 'v1' | 'v2', index: 0 | 1) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = parseFloat(e.target.value);
    if (!Number.isFinite(v)) return;
    setConfig((prev) => ({
      ...prev,
      [key]: [...prev[key]] as [number, number],
    }));
    setConfig((prev) => {
      const next = [...prev[key]] as number[];
      next[index] = v;
      return { ...prev, [key]: next as [number, number] };
    });
  };

  const fmt = (v: number) => (Number.isFinite(v) ? v.toExponential(3) : '—');

  const series = result?.data.series;
  const lastIdx = series ? series.time.length - 1 : -1;

  return (
    <div className="space-y-8">
      <SectionHeading
        eyebrow="Simulation laboratory"
        title="Two-body initial-value problem"
        description="Configure masses, positions, velocities and integrator, then run and observe the orbit in 3D. All numbers are engine-computed."
      />
      <Separator />

      <div className="grid gap-6 md:grid-cols-12">
        {/* Left: controls */}
        <div className="md:col-span-4 space-y-6">
          {/* Preset selector */}
          <Card className="p-5 reveal">
            <CardContent className="p-0 pt-1">
              <CardTitle className="text-[15px]">Physical system</CardTitle>
              <CardDescription className="mt-1 text-[12.5px] text-muted">
                Choose a ready system or configure custom values below.
              </CardDescription>
              <div className="mt-4">
                <select
                  value={selectedPreset?.id ?? ''}
                  onChange={(e) => {
                    const p = presets.find((x) => x.id === e.target.value);
                    setSelectedPreset(p ?? null);
                  }}
                  className="flex h-9 w-full rounded-[10px] border border-line bg-canvas-2 px-3 text-[12.5px] text-ink focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent"
                >
                  <option value="">Custom configuration</option>
                  {presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.description}
                    </option>
                  ))}
                </select>
              </div>
            </CardContent>
          </Card>

          {/* Config form */}
          <Card className="p-5 reveal">
            <CardContent className="p-0 pt-1">
              <CardTitle className="text-[15px]">Initial conditions</CardTitle>
              <form className="mt-4 space-y-3.5" onSubmit={(e) => e.preventDefault()}>
                <div className="space-y-1.5">
                  <Label htmlFor="m1">Mass m₁ (kg)</Label>
                  <Input id="m1" type="number" step="any" value={config.m1.toString()} onChange={handleNumber('m1')} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="m2">Mass m₂ (kg)</Label>
                  <Input id="m2" type="number" step="any" value={config.m2.toString()} onChange={handleNumber('m2')} />
                </div>
                <div className="grid gap-3 grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>r1.x (m)</Label>
                    <Input type="number" step="any" value={config.r1[0].toString()} onChange={handleVec('r1', 0)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>r1.y (m)</Label>
                    <Input type="number" step="any" value={config.r1[1].toString()} onChange={handleVec('r1', 1)} />
                  </div>
                </div>
                <div className="grid gap-3 grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>r2.x (m)</Label>
                    <Input type="number" step="any" value={config.r2[0].toString()} onChange={handleVec('r2', 0)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>r2.y (m)</Label>
                    <Input type="number" step="any" value={config.r2[1].toString()} onChange={handleVec('r2', 1)} />
                  </div>
                </div>
                <div className="grid gap-3 grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>v1.x (m/s)</Label>
                    <Input type="number" step="any" value={config.v1[0].toString()} onChange={handleVec('v1', 0)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>v1.y (m/s)</Label>
                    <Input type="number" step="any" value={config.v1[1].toString()} onChange={handleVec('v1', 1)} />
                  </div>
                </div>
                <div className="grid gap-3 grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>v2.x (m/s)</Label>
                    <Input type="number" step="any" value={config.v2[0].toString()} onChange={handleVec('v2', 0)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>v2.y (m/s)</Label>
                    <Input type="number" step="any" value={config.v2[1].toString()} onChange={handleVec('v2', 1)} />
                  </div>
                </div>
                <div className="grid gap-3 grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Total time (s)</Label>
                    <Input type="number" step="any" value={config.totalTime.toString()} onChange={handleNumber('totalTime')} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Time step dt (s)</Label>
                    <Input type="number" step="any" value={config.dt.toString()} onChange={handleNumber('dt')} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Solver</Label>
                  <select value={config.solver} onChange={(e) => setConfig({ ...config, solver: e.target.value as any })} className="flex h-9 w-full rounded-[10px] border border-line bg-canvas-2 px-3 text-[12.5px] text-ink focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent">
                    {SOLVERS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => run(false)}
                    loading={loading}
                    disabled={loading}
                  >
                    Run custom simulation
                  </Button>
                  {selectedPreset && (
                    <Button variant="subtle" size="sm" onClick={() => run(true)} loading={loading} disabled={loading}>
                      Run preset
                    </Button>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Right: 3D + data */}
        <div className="md:col-span-8 space-y-6">
          {/* 3D visualization */}
          <Card className="p-4 reveal">
            <CardContent className="p-0 pt-1">
              <div className="flex items-center justify-between mb-3">
                <CardTitle className="text-[15px]">3D orbit visualisation</CardTitle>
                <div className="flex gap-1.5">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setPlaying((p) => !p)}
                    disabled={!result || loading}
                  >
                    {playing ? <Pause size={14} /> : <Play size={14} />}
                  </Button>
                  <Button variant="ghost" size="icon-sm" onClick={() => setProgress(0)} disabled={!result}>
                    <RotateCcw size={14} />
                  </Button>
                  <Button variant="ghost" size="icon-sm" onClick={() => setResult(null)} disabled={!result}>
                    <RefreshCw size={14} />
                  </Button>
                </div>
              </div>
              <div className="relative">
                {result ? (
                  <OrbitLab
                    series={result.data.series}
                    progress={progress}
                    playing={playing}
                  />
                ) : (
                  <div className="h-[420px] flex flex-col items-center justify-center rounded-[16px] border border-dashed border-line bg-panel-2/50 text-muted">
                    <Clock size={32} className="mb-2 opacity-50" />
                    <div className="text-[13px]">Run a simulation to view the 3D orbit</div>
                  </div>
                )}
              </div>
              <div className="mt-3 flex gap-4 text-[12px] text-faint">
                <span>Body 1 <span className="text-ink">·</span> Body 2 <span className="text-ink">·</span> Centre of mass</span>
                {result?.offline && (
                  <span className="flex items-center gap-1 text-warn font-medium">
                    ● Offline demo data
                  </span>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Tabs: data / export */}
          <Tabs value={tab} onValueChange={setTab as any} className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="orbit" className="text-[12.5px]">Orbit view</TabsTrigger>
              <TabsTrigger value="data" className="text-[12.5px]">Live data</TabsTrigger>
            </TabsList>

            <TabsContent value="orbit" className="hidden" />
            <TabsContent value="data" className="reveal p-4">
              <Card className="p-4">
                <CardContent className="p-0 pt-1">
                  <CardTitle className="text-[14px] mb-3">Physics diagnostics</CardTitle>
                  {series ? (
                    <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
                      <Stat label="Steps" value={result.data.steps.toLocaleString()} accent="plain" />
                      <Stat label="Solver" value={result.data.solverLabel} accent="body2" />
                      <Stat label="Runtime" value={result.data.runtimeMs.toFixed(1)} unit="ms" accent="plain" />
                      <Stat label="Energy drift" value={fmt(result.data.energyDrift ?? 0)} accent={Math.abs(result.data.energyDrift ?? 0) < 1e-6 ? 'ok' : 'warn'} />
                      <Stat label="Separation" value={fmt(series.separation[lastIdx] ?? 0)} unit="m" accent="plain" />
                      <Stat label="Relative speed" value={fmt(series.relativeSpeed[lastIdx] ?? 0)} unit="m/s" accent="plain" />
                      <Stat label="Force" value={fmt(series.force[lastIdx] ?? 0)} unit="N" accent="plain" />
                      <Stat label="Ang. momentum drift" value={fmt(result.data.angularMomentumDrift ?? 0)} accent={Math.abs(result.data.angularMomentumDrift ?? 0) < 1e-6 ? 'ok' : 'warn'} />
                    </div>
                  ) : (
                    <div className="h-32 flex flex-col items-center justify-center rounded-[16px] border border-dashed border-line bg-panel-2/50 text-muted">
                      <Clock size={30} className="mb-2 opacity-50" />
                      <div className="text-[13px]">Run a simulation to view live diagnostics</div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </div>

      {error && (
        <Alert tone="danger" title="Simulation error">{error}</Alert>
      )}
    </div>
  );
}
