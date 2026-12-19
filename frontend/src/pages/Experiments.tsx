import { useState, useEffect } from 'react';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardTitle, CardDescription } from '../components/ui/card';
import { SectionHeading } from '../components/ui/primitives';
import { Separator } from '../components/ui/separator';
import { Alert } from '../components/ui/primitives';
import { Stat } from '../components/ui/stat';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/radix';
import {
  fetchExperimentIndex,
  runExperiment,
  type Fetched,
  type ExperimentSummary,
  type ExperimentResult,
} from '../lib/api';
import { Play, List, Activity } from 'lucide-react';

export default function Experiments() {
  const [experiments, setExperiments] = useState<ExperimentSummary[]>([]);
  const [selected, setSelected] = useState<ExperimentSummary | null>(null);
  const [result, setResult] = useState<Fetched<ExperimentResult> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<'overview' | 'table' | 'series'>('overview');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await fetchExperimentIndex();
        if (!cancelled) {
          setExperiments(data.data);
          if (data.data.length) setSelected(data.data[0]);
        }
      } catch {
        /* demo fallback handled by api */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const run = async () => {
    if (!selected) return;
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const data = await runExperiment(selected.id, {});
      setResult(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Experiment failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      <SectionHeading
        eyebrow="Controlled experiments"
        title="Eight engine-computed experiments"
        description="Reproducible numerical experiments with objectives, hypotheses, procedures, tables and measured series."
      />
      <Separator />

      <div className="grid gap-6 md:grid-cols-12">
        <div className="md:col-span-4 space-y-6">
          <Card className="p-5 reveal">
            <CardContent className="p-0 pt-1">
              <CardTitle className="text-[15px]">Experiment</CardTitle>
              <CardDescription className="mt-1 text-[12.5px] text-muted">Choose an experiment to inspect and run.</CardDescription>
              <div className="mt-3 max-h-[420px] overflow-y-auto space-y-2 pr-2">
                {experiments.map((exp) => (
                  <Button
                    key={exp.id}
                    variant={selected?.id === exp.id ? 'subtle' : 'ghost'}
                    size="sm"
                    className="w-full text-left justify-start border border-transparent hover:border-line/50 hover:bg-panel-2 data-[state=active]:bg-accent-soft data-[state=active]:border-accent/30 data-[state=active]:text-accent"
                    onClick={() => setSelected(exp)}
                  >
                    <Play size={14} className="mr-2" />
                    {exp.number}. {exp.title}
                  </Button>
                ))}
              </div>
            </CardContent>
          </Card>

          {selected && (
            <Card className="p-5 reveal">
              <CardContent className="p-0 pt-1">
                <CardTitle className="text-[15px]">Run</CardTitle>
                <CardDescription className="mt-1 text-[12.5px] text-muted">
                  Execute the experiment with default parameters via the physics engine.
                </CardDescription>
                <div className="mt-5">
                  <Button variant="primary" size="sm" onClick={run} loading={loading} className="w-full">
                    Run experiment
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="md:col-span-8 space-y-6">
          {selected && (
            <Card className="p-5 reveal">
              <CardContent className="p-0 pt-1">
                <CardTitle className="text-[15px]">{selected.number}. {selected.title}</CardTitle>
                {result?.data && (
                  <>
                    <CardDescription className="mt-1 text-[13px] text-muted leading-relaxed">
                      {result.data.objective}
                    </CardDescription>
                    <div className="mt-4 grid gap-3 grid-cols-2 md:grid-cols-4">
                      <Stat label="Independent" value={result.data.independentVariable} accent="body2" />
                      <Stat label="Measured" value={result.data.measuredQuantities.length} accent="body1" />
                      <Stat label="Duration" value={result.data.durationMs.toFixed(0)} unit="ms" accent="plain" />
                      <Stat
                        label="Parameters"
                        value={Object.keys(result.data.parameters).length}
                        accent="plain"
                      />
                    </div>
                  </>
                )}
                {!result?.data && (
                  <CardDescription className="mt-1 text-[13px] text-muted">
                    Run the experiment to see its objective, independent variable and measured quantities.
                  </CardDescription>
                )}
                <Separator className="my-4" />
                <Tabs value={tab} onValueChange={setTab as any} className="w-full">
                  <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger value="overview" className="text-[12px]">Overview</TabsTrigger>
                    <TabsTrigger value="table" className="text-[12px]">Data table</TabsTrigger>
                    <TabsTrigger value="series" className="text-[12px]">Series</TabsTrigger>
                  </TabsList>

                  <TabsContent value="overview" className="hidden" />
                  <TabsContent value="table" className="reveal p-4">
                    {result?.data.table ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-[12px] border-collapse">
                          <thead>
                            <tr className="border-b border-line text-left text-faint">
                              {result.data.table.columns.map((c) => (
                                <th key={c} className="pb-2 pr-2 font-medium text-[11px] uppercase tracking-[0.1em]">
                                  {c}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {result.data.table.rows.slice(0, 40).map((row, i) => (
                              <tr key={i} className="border-b border-line/60 hover:bg-panel-2/40">
                                {result.data.table.columns.map((c) => (
                                  <td key={c} className="py-2 pr-2 text-ink-soft">
                                    {String(row[c] ?? '—')}
                                  </td>
                                ))}
                              </tr>
                            ))}
                            {result.data.table.rows.length > 40 && (
                              <tr>
                                <td colSpan={result.data.table.columns.length} className="py-2 text-[11px] text-faint italic">
                                  Showing first 40 of {result.data.table.rows.length} rows
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="h-48 flex flex-col items-center justify-center rounded-[16px] border border-dashed border-line bg-panel-2/50 text-muted">
                        <List size={28} className="mb-2 opacity-50" />
                        <div className="text-[13px]">Run the experiment to view the data table</div>
                      </div>
                    )}
                  </TabsContent>

                  <TabsContent value="series" className="reveal p-4">
                    {result?.data.series && result.data.series.length ? (
                      <div className="space-y-4">
                        {result.data.series.map((s, i) => (
                          <Card key={i} className="p-4">
                            <CardContent className="p-0 pt-1">
                              <CardTitle className="text-[13px]">{s.label}</CardTitle>
                              <div className="mt-2 grid gap-2 grid-cols-2">
                                <div className="text-[11px] text-faint">{s.xLabel}</div>
                                <div className="text-[11px] text-faint text-right">{s.yLabel}</div>
                                <div className="font-mono text-[11px] text-ink">{s.x[0] ?? '—'} → {s.x[s.x.length - 1] ?? '—'}</div>
                                <div className="font-mono text-[11px] text-ink text-right">
                                  {s.y[0] ?? '—'} → {s.y[s.y.length - 1] ?? '—'}
                                </div>
                              </div>
                              <div className="mt-2 h-24 w-full flex items-end gap-1 overflow-hidden">
                                {s.y.map((v, j) => {
                                  const h = Math.max(2, (v / Math.max(...s.y.map(Math.abs))) * 20);
                                  return (
                                    <div
                                      key={j}
                                      className="w-full bg-accent-soft rounded-t-[2px] opacity-60"
                                      style={{ height: `${h}px` }}
                                    />
                                  );
                                })}
                              </div>
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    ) : (
                      <div className="h-48 flex flex-col items-center justify-center rounded-[16px] border border-dashed border-line bg-panel-2/50 text-muted">
                        <Activity size={28} className="mb-2 opacity-50" />
                        <div className="text-[13px]">Run the experiment to view measured series</div>
                      </div>
                    )}
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
          )}

          {result?.data.interpretation && (
            <Card className="p-5">
              <CardContent className="p-0 pt-1">
                <CardTitle className="text-[15px]">Interpretation</CardTitle>
                <CardDescription className="mt-1 text-[13px] text-muted leading-relaxed">
                  {result.data.interpretation}
                </CardDescription>
              </CardContent>
            </Card>
          )}

          {error && <Alert tone="danger" title="Experiment error">{error}</Alert>}
        </div>
      </div>
    </div>
  );
}
