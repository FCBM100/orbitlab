import * as React from 'react';
import { useState } from 'react';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardTitle, CardDescription } from '../components/ui/card';
import { SectionHeading } from '../components/ui/primitives';
import { Separator } from '../components/ui/separator';
import { Alert } from '../components/ui/primitives';
import { Stat } from '../components/ui/stat';
import { runPresetComparison, fetchPresets, type Fetched, type Preset, type CompareResult } from '../lib/api';
import { RefreshCw, Activity } from 'lucide-react';

export default function ModelComparison() {
  const [presets, setPresets] = useState<Preset[]>([]);
  const [selectedPreset, setSelectedPreset] = useState<Preset | null>(null);
  const [result, setResult] = useState<Fetched<CompareResult> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  React.useEffect(() => {
    (async () => {
      try {
        const p = await fetchPresets();
        setPresets(p.data);
        if (p.data.length) setSelectedPreset(p.data[0]);
      } catch {
        /* demo fallback handled by api */
      }
    })();
  }, []);

  const run = async () => {
    if (!selectedPreset) return;
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const data = await runPresetComparison(selectedPreset.id, undefined);
      setResult(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Comparison failed.');
    } finally {
      setLoading(false);
    }
  };

  const stats = result?.data.statistics;
  const compare = (label: string, a: number, b: number, accent: string = 'plain', unit = '') => {
    const diff = Math.abs(a - b);
    return (
      <Card key={label} className="p-4 reveal">
        <CardContent className="p-0 pt-1">
          <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-faint">{label}</div>
          <div className="mt-1 font-mono text-[15px] font-medium text-ink">{a.toExponential(3)}</div>
          <div className="text-[11.5px] text-muted">{b.toExponential(3)}</div>
          <div className={`mt-1.5 font-mono text-[12px] font-medium ${accent === 'plain' ? 'text-faint' : `text-${accent}`}`}>
            Δ {diff.toExponential(3)} {unit}
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-8">
      <SectionHeading
        eyebrow="Model comparison"
        title="Two-body vs reduced-mass"
        description="Run the full two-body model against the reduced-mass equivalent on the same initial conditions and compare trajectories."
      />
      <Separator />

      <div className="grid gap-6 md:grid-cols-12">
        <div className="md:col-span-4 space-y-6">
          <Card className="p-5 reveal">
            <CardContent className="p-0 pt-1">
              <CardTitle className="text-[15px]">System</CardTitle>
              <CardDescription className="mt-1 text-[12.5px] text-muted">Select a preset to compare both models.</CardDescription>
              <div className="mt-4">
                <select
                  value={selectedPreset?.id ?? ''}
                  onChange={(e) => {
                    const p = presets.find((x) => x.id === e.target.value);
                    setSelectedPreset(p ?? null);
                  }}
                  className="flex h-9 w-full rounded-[10px] border border-line bg-canvas-2 px-3 text-[12.5px] text-ink focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent"
                >
                  <option value="">Select a preset</option>
                  {presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.description}
                    </option>
                  ))}
                </select>
              </div>
              <div className="mt-5">
                <Button variant="primary" size="sm" onClick={run} loading={loading} disabled={loading || !selectedPreset} className="w-full">
                  Run comparison
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="p-5">
            <CardContent className="p-0 pt-1">
              <CardTitle className="text-[15px]">How to read</CardTitle>
              <CardDescription className="mt-1 text-[12.5px] text-muted leading-relaxed">
                The reduced-mass model replaces two bodies with one equivalent body of mass μ in relative
                coordinates. Δ shows the absolute difference between the two models at comparable samples.
              </CardDescription>
            </CardContent>
          </Card>
        </div>

        <div className="md:col-span-8 space-y-6">
          <Card className="p-5 reveal">
            <CardContent className="p-0 pt-1">
              <div className="flex items-center justify-between mb-3">
                <CardTitle className="text-[15px]">Error statistics</CardTitle>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={run}
                  loading={loading}
                  disabled={loading || !selectedPreset}
                >
                  <RefreshCw size={14} />
                </Button>
              </div>
              {stats ? (
                <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
                  {compare('Max position diff', stats.maxPositionDifference, stats.finalPositionDifference, 'warn', 'm')}
                  {compare('Mean position diff', stats.meanPositionDifference, stats.finalPositionDifference, 'warn', 'm')}
                  {compare('Max velocity diff', stats.maxVelocityDifference, stats.finalVelocityDifference, 'warn', 'm/s')}
                  {compare('Mean velocity diff', stats.meanVelocityDifference, stats.finalVelocityDifference, 'warn', 'm/s')}
                </div>
              ) : (
                <div className="h-56 flex flex-col items-center justify-center rounded-[16px] border border-dashed border-line bg-panel-2/50 text-muted">
                  <Activity size={30} className="mb-2 opacity-50" />
                  <div className="text-[13px]">Run a comparison to view statistics</div>
                </div>
              )}
              {result?.offline && (
                <div className="mt-3 flex items-center gap-1 text-warn font-medium text-[12px]">
                  ● Offline demo data
                </div>
              )}
              {result && (
                <div className="mt-4 grid gap-2 grid-cols-2">
                  <Stat label="Reduced mass μ" value={result.data.reducedMass.toExponential(3)} unit="kg" accent="accent" />
                  <Stat label="Total mass M" value={result.data.totalMass.toExponential(3)} unit="kg" accent="plain" />
                  <Stat label="Samples" value={result.data.statistics.samples.toLocaleString()} accent="body2" />
                  <Stat label="Runtime" value={result.data.runtimeMs.toFixed(1)} unit="ms" accent="plain" />
                </div>
              )}
            </CardContent>
          </Card>

          {error && <Alert tone="danger" title="Comparison error">{error}</Alert>}
        </div>
      </div>
    </div>
  );
}
