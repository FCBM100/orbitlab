import * as React from 'react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardTitle, CardDescription } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Stat } from '../components/ui/stat';
import { SectionHeading } from '../components/ui/primitives';
import { Separator } from '../components/ui/separator';
import { Alert } from '../components/ui/primitives';
import { calculateReducedMass, type Fetched } from '../lib/api';
import { formatSi } from '../lib/utils';
import type { CalculatorResult } from '../types';

const UNITS: { value: string; label: string }[] = [
  { value: 'kg', label: 'Kilograms (kg)' },
  { value: 'g', label: 'Grams (g)' },
  { value: 'earth', label: 'Earth masses (M⊕)' },
  { value: 'solar', label: 'Solar masses (M☉)' },
];

export default function Calculator() {
  const navigate = useNavigate();
  const [m1, setM1] = useState('1');
  const [m2, setM2] = useState('0.0123');
  const [unit, setUnit] = useState('kg' as const);
  const [result, setResult] = useState<Fetched<CalculatorResult> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const compute = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const data = await calculateReducedMass({
        m1: parseFloat(m1) || 0,
        m2: parseFloat(m2) || 0,
        unit,
      });
      setResult(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Calculation failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-10">
      <SectionHeading
        eyebrow="Reduced-mass calculator"
        title="μ = m₁m₂ / (m₁ + m₂)"
        description="Compute the reduced mass of a two-body system with worked steps and unit conversion. Results come from the physics engine."
      />

      <Separator />

      <div className="grid gap-8 md:grid-cols-12">
        {/* Input form */}
        <div className="md:col-span-5 space-y-4">
          <Card className="p-6 reveal">
            <CardContent className="p-0 pt-1">
              <CardTitle className="text-[17px]">Input masses</CardTitle>
              <CardDescription className="mt-1 text-[13px] text-muted">
                Enter both masses in the same unit. SI kilograms are used internally.
              </CardDescription>
              <form onSubmit={compute} className="mt-5 space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="m1">Mass m₁</Label>
                  <Input
                    id="m1"
                    type="number"
                    step="any"
                    value={m1}
                    onChange={(e) => setM1(e.target.value)}
                    placeholder="e.g. 5.972e24"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="m2">Mass m₂</Label>
                  <Input
                    id="m2"
                    type="number"
                    step="any"
                    value={m2}
                    onChange={(e) => setM2(e.target.value)}
                    placeholder="e.g. 7.348e22"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="unit">Unit</Label>
                  <select
                    id="unit"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as any)}
                    className="flex h-10 w-full rounded-[10px] border border-line bg-canvas-2 px-3.5 text-ink focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent"
                  >
                    {UNITS.map((u) => (
                      <option key={u.value} value={u.value}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </div>
                <Button type="submit" variant="primary" size="lg" loading={loading} className="w-full">
                  Compute reduced mass
                </Button>
              </form>
              {error && (
                <Alert tone="danger" title="Calculation error">
                  {error}
                </Alert>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Results */}
        <div className="md:col-span-7 space-y-4">
          {result && (
            <Card className="reveal p-6">
              <CardContent className="p-0 pt-1">
                <CardTitle className="text-[17px]">Results</CardTitle>
                <div className="mt-4 grid gap-3 grid-cols-2 md:grid-cols-3">
                  <Stat
                    label="Reduced mass μ"
                    value={formatSi(result.data.results.reducedToTotalRatio > 0 ? result.data.si.mu : 0, 4)}
                    unit="kg"
                    accent="accent"
                  />
                  <Stat
                    label="Total mass M"
                    value={formatSi(result.data.si.totalMass, 4)}
                    unit="kg"
                    accent="plain"
                  />
                  <Stat
                    label="μ / M"
                    value={result.data.results.reducedToTotalRatio.toFixed(4)}
                    accent="body2"
                    hint="Max 0.25 for equal masses"
                  />
                </div>
                <Stat
                  label="μ / lighter body"
                  value={result.data.results.reducedToLighterRatio.toFixed(4)}
                  accent="body1"
                  hint="Always ≤ 1"
                  className="mt-3"
                />
                <Separator />
                <div className="space-y-3">
                  {result.data.steps.map((step, i) => (
                    <Card key={i} className="p-4 border-line/60">
                      <CardContent className="p-0">
                        <div className="text-[12px] font-medium text-faint uppercase tracking-[0.1em] mb-1">
                          {step.title}
                        </div>
                        <div className="font-mono text-[12.5px] text-ink-soft mb-1">{step.expression}</div>
                        <div className="text-[12.5px] text-muted">{step.note}</div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="p-6">
            <CardTitle className="text-[17px]">About reduced mass</CardTitle>
            <CardDescription className="mt-1 text-[13.5px] text-muted leading-relaxed">
              The reduced mass lets you treat a two-body problem as an equivalent one-body problem in
              relative coordinates. It is always smaller than (or equal to) the lighter body and peaks at
              one quarter of the total mass when both masses are equal. Use it in the{' '}
              <Button variant="ghost" size="sm" onClick={() => navigate('/simulation')}>
                Simulation Lab
              </Button>
              .
            </CardDescription>
          </Card>
        </div>
      </div>
    </div>
  );
}
