import { Card, CardContent, CardTitle, CardDescription } from '../components/ui/card';
import { Math } from '../components/ui/math';
import { SectionHeading } from '../components/ui/primitives';
import { Separator } from '../components/ui/separator';
import { Alert } from '../components/ui/primitives';
import { InfoTip } from '../components/ui/radix';

const sections = [
  {
    title: "Newton's law of universal gravitation",
    body: 'Two point masses attract each other with a force proportional to the product of their masses and inversely proportional to the square of their separation.',
    formula: '\\( F = G \\frac{m_1 m_2}{r^2} \\)',
    note:
      'G = 6.67430×10⁻¹¹ m³ kg⁻¹ s⁻². The force on each body is equal and opposite, directed along the line joining the centres.',
  },
  {
    title: 'Equations of motion',
    body: 'Each body accelerates under the gravitational pull of the other. In inertial coordinates:',
    formula: [
      '\\( \\ddot{\\mathbf r}_1 = \\frac{G m_2}{r^3} (\\mathbf r_2 - \\mathbf r_1) \\)',
      '\\( \\ddot{\\mathbf r}_2 = \\frac{G m_1}{r^3} (\\mathbf r_1 - \\mathbf r_2) \\)',
    ].join('\n'),
    note: 'where \\( r = \\|\\mathbf r_2 - \\mathbf r_1\\| \\) is the instantaneous separation.',
  },
  {
    title: 'Centre of mass',
    body: 'The centre of mass moves at constant velocity (no external forces), so the internal dynamics separate cleanly from the drift of the system.',
    formula: '\\( \\mathbf R = \\frac{m_1 \\mathbf r_1 + m_2 \\mathbf r_2}{m_1 + m_2} \\)',
    note: 'The relative coordinate \\( \\mathbf r = \\mathbf r_2 - \\mathbf r_1 \\) obeys an equivalent one-body equation.',
  },
  {
    title: 'Reduced mass',
    body: 'The two-body problem reduces to a single body of reduced mass \\( \\mu \\) moving in the gravitational field of the total mass \\( M \\).',
    formula: '\\( \\mu = \\frac{m_1 m_2}{m_1 + m_2}, \\qquad M = m_1 + m_2, \\qquad \\ddot{\\mathbf r} = -\\frac{G M}{r^3} \\mathbf r \\)',
    note:
      '\\mu is always smaller than the lighter body and reaches its maximum (\\( M/4 \\)) when the masses are equal. Use the Reduced Mass calculator to explore values.',
  },
  {
    title: 'Conserved quantities',
    body: 'In the absence of non-gravitational forces, mechanical energy and angular momentum are conserved — key diagnostics of integrator accuracy.',
    formula: [
      '\\( E = \\frac{1}{2}\\mu \\|\\dot{\\mathbf r}\\|^2 - \\frac{G m_1 m_2}{r} \\)',
      '\\( \\mathbf L = \\mu (\\mathbf r \\times \\dot{\\mathbf r}) \\)',
    ].join('\n'),
    note: 'Drift in E or L over a run signals numerical integration error rather than physics.',
  },
  {
    title: 'Orbital energy and classification',
    body: 'The sign of the specific orbital energy determines the trajectory type.',
    formula: '\\( \\varepsilon = \\frac{v^2}{2} - \\frac{GM}{r} \\quad \\begin{cases} < 0 &: \\text{bound (elliptical)} \\\\ = 0 &: \\text{parabolic} \\\\ > 0 &: \\text{unbound (hyperbolic)} \\end{cases} \\)',
    note: 'Bound orbits are closed ellipses with the centre of mass at one focus (Kepler’s first law).',
  },
];

export default function Theory() {
  return (
    <div className="space-y-10">
      <SectionHeading
        eyebrow="Reference derivation"
        title="Theory & equations"
        description="Newtonian two-body gravitation, centre-of-mass reduction, reduced mass, and conservation laws. All equations are typeset with KaTeX."
      />

      <Separator />

      <div className="space-y-6">
        {sections.map((s, i) => (
          <Card key={i} className="reveal p-0 overflow-hidden">
            <CardContent className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <CardTitle className="text-[17px]">{s.title}</CardTitle>
                <InfoTip>
                  {i === 3
                    ? 'The reduced mass lets you simulate the two-body system as one equivalent body — the basis of the Simulation Lab and Model Comparison pages.'
                    : 'A conserved quantity means its value stays constant along a true trajectory; numerical drift measures solver error.'}
                </InfoTip>
              </div>
              <p className="text-[13.5px] text-muted leading-relaxed mb-4">{s.body}</p>
              <Math formula={s.formula} display />
              <p className="mt-3 text-[12.5px] text-faint leading-relaxed">{s.note}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Separator />

      <Card className="p-6">
        <CardTitle className="text-[17px]">Units & constants</CardTitle>
        <CardDescription className="mt-1">
          ORBITLAB works exclusively in SI units: metres (m), kilograms (kg), seconds (s). The gravitational constant is fixed at
          <span className="font-mono text-accent">G = 6.67430×10⁻¹¹ m³ kg⁻¹ s⁻²</span>. Mass inputs may be entered in kg, grams, Earth masses or solar masses and are converted internally.
        </CardDescription>
      </Card>

      <Alert tone="offline" title="Backend-authoritative">
        Every scientific value on this site is produced by the Python/NumPy/SciPy engine exposed through the FastAPI service. The frontend only visualises precomputed samples and never fabricates data.
      </Alert>
    </div>
  );
}
