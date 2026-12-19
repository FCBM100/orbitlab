import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardTitle, CardDescription } from '../components/ui/card';
import { Stat } from '../components/ui/stat';
import { Separator } from '../components/ui/separator';
import { OrbitHero } from '../components/three/OrbitHero';
import { Rocket, Compass, Plus, Activity } from 'lucide-react';

const STATS = [
  { label: 'Gravitational constant', value: '6.67430×10⁻¹¹', unit: 'm³ kg⁻¹ s⁻²', accent: 'plain' },
  { label: 'Supported integrators', value: '4', unit: 'Euler · Verlet · RK4 · DOP853', accent: 'accent' },
  { label: 'Controlled experiments', value: '8', unit: 'Engine-computed & verified', accent: 'body2' },
  { label: 'Dimensions', value: '2D', unit: 'Planar two-body problem', accent: 'body1' },
];

export default function Home() {
  const navigate = useNavigate();
  return (
    <div className="space-y-12">
      {/* Hero — asymmetric split: content left, 3D right */}
      <div className="grid gap-8 items-center border-b border-line/60 pb-8 md:grid-cols-12">
        <div className="md:col-span-5 space-y-4">
          <div className="eyebrow">ORBITLAB · Computational Physics Laboratory</div>
          <h1 className="text-[34px] leading-[1.15] tracking-tight">
            Two-body Newtonian gravitation,<br />
            computed and visualised.
          </h1>
          <p className="text-[15px] leading-relaxed text-muted max-w-[46ch]">
            An interactive web laboratory for reduced-mass computation, numerical integration,
            model comparison, and controlled experiments. Every number is produced by the Python /
            NumPy / SciPy physics engine — never fabricated.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button variant="primary" size="lg" onClick={() => navigate('/simulation')}>
              Open Simulation Lab <span aria-hidden>→</span>
            </Button>
            <Button variant="outline" size="lg">
              View Experiments
            </Button>
          </div>
        </div>
        <div className="md:col-span-7">
          <OrbitHero />
        </div>
      </div>

      <Separator />

      {/* Stats row — asymmetric grid */}
      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
        {STATS.map((s, i) => (
          <Stat key={i} {...s} className="reveal" />
        ))}
      </div>

      {/* Capabilities */}
      <div className="grid gap-6 md:grid-cols-3">
        {[
          {
            icon: Rocket,
            title: 'Simulation Lab',
            body: 'Configure masses, positions, velocities and solver, then run the initial-value problem and watch the orbit animate in 3D.',
          },
          {
            icon: Compass,
            title: 'Model Comparison',
            body: 'Compare the full two-body model against the reduced-mass equivalent with live error statistics.',
          },
          {
            icon: Plus,
            title: 'Experiments',
            body: 'Eight controlled engine-computed experiments with tables, charts and interpretations.',
          },
          {
            icon: Activity,
            title: 'Analysis',
            body: 'Aggregated conservation, accuracy, sensitivity and mass-ratio results across all runs.',
          },
        ].map((item, i) => (
          <Card key={i} className="reveal p-6">
            <CardContent className="p-0 pt-1">
              <div className="size-9 rounded-[12px] bg-accent-soft border border-accent/20 flex items-center justify-center mb-4">
                <item.icon className="size-5 text-accent" />
              </div>
              <CardTitle className="text-[16px]">{item.title}</CardTitle>
              <CardDescription>{item.body}</CardDescription>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
