# ORBITLAB API Reference

The ORBITLAB physics service is a FastAPI application exposing the Python/NumPy/SciPy engine over HTTP. Every response is produced by the engine; nothing is hard-coded or fabricated.

Run locally from `backend/`:

```bash
PYTHONPATH=. uvicorn app.main:app --reload --port 8000
```

Interactive docs: `http://127.0.0.1:8000/docs` (OpenAPI/Swagger).

All JSON bodies and responses use SI units: metres (m), kilograms (kg), seconds (s).

## Base URL

`http://127.0.0.1:8000`

## System

### GET /

Service banner.

### GET /api/health

Liveness and environment report.

Response:
```json
{
  "status": "ok",
  "service": "ORBITLAB Physics API",
  "version": "1.0.0",
  "engine": "Python + NumPy + SciPy",
  "python": "3.10.12",
  "numpy": "2.2.6",
  "scipy": "1.15.3",
  "timestamp": "2026-12-18T..."
}
```

### GET /api/constants

Physical constants, unit system, and supported solvers.

Response fields: `units`, `G`, `G_unit`, `massUnits` (`kg`, `g`, `earth`, `solar`), `referenceMasses` (`earth`, `moon`, `sun`), `solvers`, `dimensions` (2).

## Presets

### GET /api/presets

List all eight ready-to-run physical systems. Each preset includes `id`, `name`, `description`, masses, initial positions/velocities, `totalTime`, `dt`, default `solver`, `G`, and `tags`.

Preset IDs: `circular`, `elliptical`, `parabolic`, `hyperbolic`, `equal-mass`, `unequal-mass`, `extreme-ratio`, `earth-moon`.

## Reduced-mass calculator

### POST /api/calculator/reduced-mass

Body: `{ m1, m2, unit }` where `unit` is one of `kg`, `g`, `earth`, `solar`.

Returns SI-converted masses, total mass, reduced mass `μ = m₁m₂/(m₁+m₂)`, ratios, and worked calculation steps.

## Simulation

### POST /api/simulation/two-body

Integrate the full two-body initial-value problem. Body: `SimulationRequest` (masses, positions, velocities, `totalTime`, `dt`, `solver`, `G`, `rtol`, `atol`, `collisionRadius`, `sampleLimit`).

Returns `model`, `config`, solver info, `steps`, `runtimeMs`, `terminated`, `sampled`, `reducedMass`, `totalMass`, drifts, osculating elements (initial/final), and sampled `series` (time, r1, v1, r2, v2, com, relative, separation, relativeSpeed, force, energy, angularMomentum).

### POST /api/simulation/reduced-mass

Integrate the equivalent one-body reduced-mass problem. Same request shape.

### POST /api/simulation/preset

Body: `{ presetId, solver?, timeScale?, stepScale? }`.

Runs the preset's two-body model plus its reduced-mass counterpart in a single request, bundling `reducedModel` (relative trajectory, drifts) and `runtimeMs`. Used by the Simulation Lab.

### POST /api/simulation/compare

Body: `{ presetId, solver? }`.

Runs both models on identical initial conditions and compares them. Returns `statistics` (max/mean/final position and velocity differences, relative difference, samples), `runtimeMs`, elements, and aligned `series` (`originalRelative`, `reducedRelative`, `positionDifference`, `velocityDifference`).

## Experiments

### GET /api/experiments

List the eight experiments (`id`, `number`, `title`).

### POST /api/experiments/{experiment_id}/run

Body: `{ parameters }` (optional; defaults used when omitted).

Execute one experiment. Returns metadata (`objective`, `question`, `hypothesis`, `independentVariable`, `controlledVariables`, `procedure`, `measuredQuantities`, `expectedBehaviour`), `parameters`, `table` (columns + rows), `series` (chart data), `metrics`, `interpretation`, and `durationMs`.

Experiment IDs: `reduced-mass-ratio`, `force-separation`, `velocity-orbit`, `energy-conservation`, `angular-momentum`, `integrator-comparison`, `timestep-sensitivity`, `extreme-ratio`.

## Errors

Validation failures return HTTP 422 with a `detail` message. Unknown presets/experiments return 404. Non-finite floats are sanitised to `null` so all responses remain valid JSON.

## Offline behaviour

Read-only endpoints (`/api/health`, `/api/constants`, `/api/presets`, `/api/experiments`) and preset/demo reads fall back to bundled demo JSON in `frontend/public/demo/` when the service is unreachable. Custom calculations/simulations require the live engine and return an `offline-unavailable` error otherwise.
