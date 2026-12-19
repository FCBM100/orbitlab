"""ORBITLAB FastAPI application: exposes the Python physics engine over HTTP.

Run locally from the ``backend`` directory:

    uvicorn app.main:app --reload --port 8000

The interactive API documentation is then available at ``/docs``.
"""

from __future__ import annotations

import math
import platform
import sys
import time
from datetime import datetime, timezone
from typing import Any

import numpy as np
import scipy
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.schemas import (
    CalculatorRequest,
    ExperimentRequest,
    PresetSimulationRequest,
    SimulationRequest,
)
from experiments import ExperimentError, list_experiments, run_experiment
from physics.constants import G_SI, M_EARTH, M_MOON, M_SUN, MASS_UNITS
from physics.presets import PRESETS, get_preset, list_presets
from physics.twobody import (
    mechanical_energy,
    reduced_mass,
    reduced_mass_ratio,
    relative_angular_momentum,
    total_mass,
)
from solvers.integrators import SOLVER_LABELS, SUPPORTED_SOLVERS
from solvers.simulation import (
    SimulationConfig,
    SimulationError,
    compare_models,
    sample_indices,
    simulate_reduced_mass,
    simulate_two_body,
)

APP_VERSION = "1.0.0"

app = FastAPI(
    title="ORBITLAB Physics API",
    version=APP_VERSION,
    description=(
        "Computational two-body physics laboratory. Every number returned by this service "
        "is produced by the Python/NumPy/SciPy engine in the `physics`, `solvers` and "
        "`experiments` packages."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:4173", "http://127.0.0.1:4173"],
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Error handling — every failure returns a human-readable English message.
# ---------------------------------------------------------------------------
@app.exception_handler(SimulationError)
async def simulation_error_handler(_request: Request, exc: SimulationError) -> JSONResponse:
    return JSONResponse(status_code=422, content={"detail": str(exc), "error": "simulation_error"})


@app.exception_handler(ExperimentError)
async def experiment_error_handler(_request: Request, exc: ExperimentError) -> JSONResponse:
    return JSONResponse(status_code=422, content={"detail": str(exc), "error": "experiment_error"})


@app.exception_handler(KeyError)
async def key_error_handler(_request: Request, exc: KeyError) -> JSONResponse:
    message = exc.args[0] if exc.args else "Unknown key."
    return JSONResponse(status_code=404, content={"detail": str(message), "error": "not_found"})


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _config_from_request(payload: SimulationRequest) -> SimulationConfig:
    try:
        return SimulationConfig(
            m1=payload.m1,
            m2=payload.m2,
            r1=(payload.r1.x, payload.r1.y),
            r2=(payload.r2.x, payload.r2.y),
            v1=(payload.v1.x, payload.v1.y),
            v2=(payload.v2.x, payload.v2.y),
            total_time=payload.totalTime,
            dt=payload.dt,
            solver=payload.solver,
            G=payload.G,
            rtol=payload.rtol,
            atol=payload.atol,
            collision_radius=payload.collisionRadius,
            sample_limit=payload.sampleLimit,
        )
    except SimulationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


def _config_from_preset(payload: PresetSimulationRequest) -> SimulationConfig:
    try:
        preset = get_preset(payload.presetId)
    except KeyError:
        available = ", ".join(PRESETS.keys())
        raise HTTPException(status_code=404, detail=f"Unknown preset '{payload.presetId}'. Available presets: {available}.")
    overrides: dict[str, Any] = {}
    if payload.solver is not None:
        overrides["solver"] = payload.solver
    if payload.timeScale is not None:
        overrides["total_time"] = preset.total_time * payload.timeScale
    if payload.stepScale is not None:
        overrides["dt"] = preset.dt * payload.stepScale
    try:
        return SimulationConfig.from_preset(preset, **overrides)
    except SimulationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


def _json_safe(value: Any) -> Any:
    """Recursively replace non-finite floats with ``None`` so JSON stays valid."""
    if isinstance(value, float):
        return value if math.isfinite(value) else None
    if isinstance(value, dict):
        return {key: _json_safe(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_json_safe(item) for item in value]
    if isinstance(value, (np.floating, np.integer)):
        return _json_safe(value.item())
    return value


# ---------------------------------------------------------------------------
# System
# ---------------------------------------------------------------------------
@app.get("/", tags=["system"])
def root() -> dict[str, Any]:
    """Service banner."""
    return {"name": "ORBITLAB Physics API", "version": APP_VERSION, "docs": "/docs", "health": "/api/health"}


@app.get("/api/health", tags=["system"])
def health() -> dict[str, Any]:
    """Liveness and environment report used by the web client."""
    return {
        "status": "ok",
        "service": "ORBITLAB Physics API",
        "version": APP_VERSION,
        "engine": "Python + NumPy + SciPy",
        "python": platform.python_version(),
        "numpy": np.__version__,
        "scipy": scipy.__version__,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/api/constants", tags=["system"])
def constants() -> dict[str, Any]:
    """Physical constants and the unit system used by every endpoint."""
    return {
        "units": "SI (metre, kilogram, second)",
        "G": G_SI,
        "G_unit": "m^3 kg^-1 s^-2",
        "massUnits": MASS_UNITS,
        "referenceMasses": {"earth": M_EARTH, "moon": M_MOON, "sun": M_SUN},
        "solvers": [{"id": solver, "label": SOLVER_LABELS[solver]} for solver in SUPPORTED_SOLVERS],
        "dimensions": 2,
    }


# ---------------------------------------------------------------------------
# Presets
# ---------------------------------------------------------------------------
@app.get("/api/presets", tags=["simulation"])
def presets() -> dict[str, Any]:
    """Return every ready-to-run physical system."""
    return {"presets": list_presets()}


# ---------------------------------------------------------------------------
# Reduced-mass calculator
# ---------------------------------------------------------------------------
@app.post("/api/calculator/reduced-mass", tags=["calculator"])
def calculator_reduced_mass(payload: CalculatorRequest) -> dict[str, Any]:
    """Convert the masses to SI and return the reduced mass with worked steps."""
    factor = MASS_UNITS[payload.unit]
    m1 = payload.m1 * factor
    m2 = payload.m2 * factor
    mu = reduced_mass(m1, m2)
    M = total_mass(m1, m2)
    ratio = reduced_mass_ratio(m1, m2)

    steps = [
        {
            "title": "Step 1 — Identify the input masses",
            "expression": f"m1 = {m1:.6g} kg,  m2 = {m2:.6g} kg",
            "note": f"Both values were converted from {payload.unit} to kilograms." if payload.unit != "kg" else "Both values are already in kilograms.",
        },
        {
            "title": "Step 2 — Apply the reduced-mass formula",
            "expression": "mu = m1 m2 / (m1 + m2)",
            "note": "This is the mass of the equivalent one-body problem in relative coordinates.",
        },
        {
            "title": "Step 3 — Substitute the numerical values",
            "expression": f"mu = ({m1:.6g} x {m2:.6g}) / ({m1:.6g} + {m2:.6g})",
            "note": f"The total mass M = m1 + m2 = {M:.6g} kg.",
        },
        {
            "title": "Step 4 — Calculate the result",
            "expression": f"mu = {m1 * m2:.6g} / {M:.6g} = {mu:.6g} kg",
            "note": f"mu / M = {ratio:.6g} (the maximum value 0.25 occurs for equal masses).",
        },
        {
            "title": "Step 5 — State the result with its unit",
            "expression": f"mu = {mu:.6g} kg",
            "note": "The reduced mass is always smaller than or equal to the lighter body.",
        },
    ]

    return _json_safe(
        {
            "input": {"m1": payload.m1, "m2": payload.m2, "unit": payload.unit},
            "si": {"m1": m1, "m2": m2, "mu": mu, "totalMass": M},
            "results": {
                "body1Mass": m1,
                "body2Mass": m2,
                "totalMass": M,
                "reducedMass": mu,
                "reducedToTotalRatio": ratio,
                "reducedToLighterRatio": mu / min(m1, m2),
            },
            "steps": steps,
        }
    )


# ---------------------------------------------------------------------------
# Simulation
# ---------------------------------------------------------------------------
@app.post("/api/simulation/two-body", tags=["simulation"])
def simulation_two_body(payload: SimulationRequest) -> dict[str, Any]:
    """Integrate the full two-body initial-value problem."""
    result = simulate_two_body(_config_from_request(payload))
    return _json_safe(result.to_dict())


@app.post("/api/simulation/reduced-mass", tags=["simulation"])
def simulation_reduced_mass(payload: SimulationRequest) -> dict[str, Any]:
    """Integrate the equivalent one-body (reduced-mass) problem."""
    result = simulate_reduced_mass(_config_from_request(payload))
    return _json_safe(result.to_dict())


@app.post("/api/simulation/preset", tags=["simulation"])
def simulation_preset(payload: PresetSimulationRequest) -> dict[str, Any]:
    """Run the two-body model for a named preset plus its reduced-mass counterpart.

    The response bundles both trajectories, the live diagnostics and the
    osculating orbital elements so the Simulation Lab needs a single request.
    """
    config = _config_from_preset(payload)
    started = time.perf_counter()
    body = simulate_two_body(config)
    reduced = simulate_reduced_mass(config)
    runtime_ms = (time.perf_counter() - started) * 1e3
    payload_out = body.to_dict()
    reduced_idx = sample_indices(len(reduced.time), config.sample_limit)
    payload_out["reducedModel"] = {
        "relative": _round(reduced.r[reduced_idx]),
        "relativeVelocity": _round(reduced.v[reduced_idx]),
        "energyDrift": reduced.energy_drift(),
        "angularMomentumDrift": reduced.angular_momentum_drift(),
    }
    payload_out["runtimeMs"] = runtime_ms
    payload_out["presetId"] = payload.presetId
    return _json_safe(payload_out)


@app.post("/api/simulation/compare", tags=["simulation"])
def simulation_compare(payload: PresetSimulationRequest) -> dict[str, Any]:
    """Run both models on the same initial conditions and compare them."""
    config = _config_from_preset(payload)
    result = compare_models(config)
    return _json_safe(result.to_dict())


# ---------------------------------------------------------------------------
# Experiments
# ---------------------------------------------------------------------------
@app.get("/api/experiments", tags=["experiments"])
def experiments_index() -> dict[str, Any]:
    """List the eight experiments."""
    return {"experiments": list_experiments()}


@app.post("/api/experiments/{experiment_id}/run", tags=["experiments"])
def experiments_run(experiment_id: str, payload: ExperimentRequest | None = None) -> dict[str, Any]:
    """Execute one experiment with optional parameters."""
    parameters = payload.parameters if payload is not None else {}
    result = run_experiment(experiment_id, parameters)
    return _json_safe(result)


def _round(values: np.ndarray, decimals: int = 9) -> list:
    arr = np.asarray(values, dtype=float)
    if arr.ndim == 1:
        return [float(f"{x:.{decimals}g}") for x in arr]
    return [[float(f"{x:.{decimals}g}") for x in row] for row in arr]


if __name__ == "__main__":  # pragma: no cover
    import uvicorn

    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=False)
