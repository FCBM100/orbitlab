"""End-to-end simulation of the two-body system and of its reduced-mass form.

Two independent initial-value problems are integrated:

``TwoBodySystem``
    Eight state variables, positions and velocities of both bodies, with the
    full mutual Newtonian acceleration.

``ReducedMassSystem``
    Four state variables describing the relative motion of a single particle of
    mass ``mu`` in the field of the total mass ``M``.

Both systems are integrated with the same solver, the same time grid and the
same physical parameters, which makes the comparison in
:func:`compare_models` a like-for-like numerical experiment.
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Any

import numpy as np

from physics.constants import G_SI
from physics.orbital import OrbitalElements, orbital_elements
from physics.twobody import (
    angular_momentum,
    center_of_mass,
    center_of_mass_velocity,
    gravitational_accelerations,
    mechanical_energy,
    reduced_mass,
    relative_acceleration,
    relative_angular_momentum,
    relative_position,
    relative_velocity,
    separation,
)
from solvers.integrators import SOLVER_LABELS, solve

MAX_STEPS = 400_000
MIN_STEPS = 20


class SimulationError(ValueError):
    """Raised for physically or numerically invalid simulation requests."""


# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------
@dataclass
class SimulationConfig:
    """Complete description of an initial-value problem."""

    m1: float
    m2: float
    r1: tuple[float, float] = (-1.0, 0.0)
    v1: tuple[float, float] = (0.0, 0.0)
    r2: tuple[float, float] = (1.0, 0.0)
    v2: tuple[float, float] = (0.0, 0.0)
    total_time: float = 1.0
    dt: float = 1.0e-3
    solver: str = "rk4"
    G: float = G_SI
    rtol: float = 1.0e-10
    atol: float = 1.0e-12
    collision_radius: float = 0.0
    sample_limit: int = 1200

    def __post_init__(self) -> None:
        self.m1 = float(self.m1)
        self.m2 = float(self.m2)
        self.total_time = float(self.total_time)
        self.dt = float(self.dt)
        self.G = float(self.G)
        self.r1 = (float(self.r1[0]), float(self.r1[1]))
        self.r2 = (float(self.r2[0]), float(self.r2[1]))
        self.v1 = (float(self.v1[0]), float(self.v1[1]))
        self.v2 = (float(self.v2[0]), float(self.v2[1]))
        self._validate()

    def _validate(self) -> None:
        if self.m1 <= 0.0 or self.m2 <= 0.0:
            raise SimulationError("Both masses must be strictly positive.")
        if self.G <= 0.0:
            raise SimulationError("The gravitational constant must be positive.")
        if self.total_time <= 0.0:
            raise SimulationError("The total simulation time must be positive.")
        if self.dt <= 0.0:
            raise SimulationError("The time step must be positive.")
        if self.dt >= self.total_time:
            raise SimulationError("The time step must be smaller than the total simulation time.")
        steps = self.total_time / self.dt
        if steps < MIN_STEPS:
            raise SimulationError(
                f"The request produces only {steps:.0f} steps; use at least {MIN_STEPS} for a meaningful trajectory."
            )
        if steps > MAX_STEPS:
            raise SimulationError(
                f"The request produces {steps:.0f} steps, above the limit of {MAX_STEPS}. "
                "Increase the time step or reduce the total time."
            )
        if separation(self.r1, self.r2) <= 0.0:
            raise SimulationError("The two bodies cannot start at the same position.")
        if self.collision_radius < 0.0:
            raise SimulationError("The collision radius cannot be negative.")

    @property
    def steps(self) -> int:
        return int(round(self.total_time / self.dt))

    @property
    def total_mass(self) -> float:
        return self.m1 + self.m2

    @property
    def reduced_mass(self) -> float:
        return reduced_mass(self.m1, self.m2)

    def time_grid(self) -> np.ndarray:
        """Return the uniform integration grid, ending exactly at ``total_time``."""
        return np.linspace(0.0, self.total_time, self.steps + 1)

    def to_dict(self) -> dict[str, Any]:
        return {
            "m1": self.m1,
            "m2": self.m2,
            "r1": list(self.r1),
            "v1": list(self.v1),
            "r2": list(self.r2),
            "v2": list(self.v2),
            "totalTime": self.total_time,
            "dt": self.dt,
            "solver": self.solver,
            "G": self.G,
            "rtol": self.rtol,
            "atol": self.atol,
            "collisionRadius": self.collision_radius,
        }

    @classmethod
    def from_preset(cls, preset, **overrides: Any) -> "SimulationConfig":
        """Build a configuration from a :class:`physics.presets.Preset`."""
        values = dict(
            m1=preset.m1,
            m2=preset.m2,
            r1=preset.r1,
            v1=preset.v1,
            r2=preset.r2,
            v2=preset.v2,
            total_time=preset.total_time,
            dt=preset.dt,
            solver=preset.solver,
            G=preset.G,
        )
        values.update(overrides)
        return cls(**values)


# ---------------------------------------------------------------------------
# Dynamical systems
# ---------------------------------------------------------------------------
class TwoBodySystem:
    """Full two-body system in eight-dimensional state space."""

    def __init__(self, m1: float, m2: float, G: float = G_SI) -> None:
        self.m1, self.m2, self.G = m1, m2, G

    def derivative(self, _t: float, y: np.ndarray) -> np.ndarray:
        r1, r2, v1, v2 = y[0:2], y[2:4], y[4:6], y[6:8]
        a1, a2 = gravitational_accelerations(self.m1, self.m2, r1, r2, self.G)
        return np.concatenate((v1, v2, a1, a2))

    def acceleration(self, y: np.ndarray) -> np.ndarray:
        a1, a2 = gravitational_accelerations(self.m1, self.m2, y[0:2], y[2:4], self.G)
        return np.concatenate((a1, a2))


class ReducedMassSystem:
    """Relative motion of the equivalent one-body problem."""

    def __init__(self, m1: float, m2: float, G: float = G_SI) -> None:
        self.m1, self.m2, self.G = m1, m2, G

    def derivative(self, _t: float, y: np.ndarray) -> np.ndarray:
        r, v = y[0:2], y[2:4]
        return np.concatenate((v, relative_acceleration(self.m1, self.m2, r, self.G)))

    def acceleration(self, y: np.ndarray) -> np.ndarray:
        return relative_acceleration(self.m1, self.m2, y[0:2], self.G)


# ---------------------------------------------------------------------------
# Results
# ---------------------------------------------------------------------------
@dataclass
class TwoBodyResult:
    time: np.ndarray
    r1: np.ndarray
    v1: np.ndarray
    r2: np.ndarray
    v2: np.ndarray
    config: SimulationConfig
    energy: np.ndarray
    angular_momentum: np.ndarray
    terminated: bool
    runtime_ms: float
    elements_initial: OrbitalElements
    elements_final: OrbitalElements
    metadata: dict[str, Any] = field(default_factory=dict)

    # -- derived series ----------------------------------------------------
    @property
    def com(self) -> np.ndarray:
        m1, m2 = self.config.m1, self.config.m2
        return (m1 * self.r1 + m2 * self.r2) / (m1 + m2)

    @property
    def com_velocity(self) -> np.ndarray:
        m1, m2 = self.config.m1, self.config.m2
        return (m1 * self.v1 + m2 * self.v2) / (m1 + m2)

    @property
    def relative(self) -> np.ndarray:
        return self.r1 - self.r2

    @property
    def relative_velocity_series(self) -> np.ndarray:
        return self.v1 - self.v2

    @property
    def separation(self) -> np.ndarray:
        return np.linalg.norm(self.relative, axis=1)

    @property
    def relative_speed(self) -> np.ndarray:
        return np.linalg.norm(self.relative_velocity_series, axis=1)

    @property
    def force(self) -> np.ndarray:
        return self.config.G * self.config.m1 * self.config.m2 / self.separation ** 2

    def energy_drift(self) -> float | None:
        """Relative energy drift ``max|E - E0| / |E0|`` (``None`` when ``E0 = 0``)."""
        e0 = float(self.energy[0])
        if e0 == 0.0 or not np.isfinite(e0):
            return None
        value = float(np.max(np.abs(self.energy - e0)) / abs(e0))
        return value if np.isfinite(value) else None

    def angular_momentum_drift(self) -> float | None:
        """Relative angular-momentum drift ``max|L - L0| / |L0|``."""
        l0 = float(self.angular_momentum[0])
        if l0 == 0.0 or not np.isfinite(l0):
            return None
        value = float(np.max(np.abs(self.angular_momentum - l0)) / abs(l0))
        return value if np.isfinite(value) else None

    def to_dict(self) -> dict[str, Any]:
        idx = sample_indices(len(self.time), self.config.sample_limit)
        return {
            "model": "two-body",
            "config": self.config.to_dict(),
            "solver": self.config.solver,
            "solverLabel": SOLVER_LABELS[self.config.solver],
            "steps": int(len(self.time) - 1),
            "runtimeMs": self.runtime_ms,
            "terminated": self.terminated,
            "sampled": int(len(idx)),
            "reducedMass": self.config.reduced_mass,
            "totalMass": self.config.total_mass,
            "energyDrift": self.energy_drift(),
            "angularMomentumDrift": self.angular_momentum_drift(),
            "elementsInitial": self.elements_initial.to_dict(),
            "elementsFinal": self.elements_final.to_dict(),
            "series": {
                "time": _round_list(self.time[idx]),
                "r1": _round_list(self.r1[idx]),
                "v1": _round_list(self.v1[idx]),
                "r2": _round_list(self.r2[idx]),
                "v2": _round_list(self.v2[idx]),
                "com": _round_list(self.com[idx]),
                "relative": _round_list(self.relative[idx]),
                "separation": _round_list(self.separation[idx]),
                "relativeSpeed": _round_list(self.relative_speed[idx]),
                "force": _round_list(self.force[idx]),
                "energy": _round_list(self.energy[idx]),
                "angularMomentum": _round_list(self.angular_momentum[idx]),
            },
        }


@dataclass
class ReducedMassResult:
    time: np.ndarray
    r: np.ndarray
    v: np.ndarray
    config: SimulationConfig
    energy: np.ndarray
    angular_momentum: np.ndarray
    terminated: bool
    runtime_ms: float
    elements_initial: OrbitalElements
    elements_final: OrbitalElements

    @property
    def separation(self) -> np.ndarray:
        return np.linalg.norm(self.r, axis=1)

    @property
    def speed(self) -> np.ndarray:
        return np.linalg.norm(self.v, axis=1)

    def energy_drift(self) -> float | None:
        """Relative energy drift ``max|E - E0| / |E0|`` (``None`` when ``E0 = 0``)."""
        e0 = float(self.energy[0])
        if e0 == 0.0 or not np.isfinite(e0):
            return None
        value = float(np.max(np.abs(self.energy - e0)) / abs(e0))
        return value if np.isfinite(value) else None

    def angular_momentum_drift(self) -> float | None:
        """Relative angular-momentum drift ``max|L - L0| / |L0|``."""
        l0 = float(self.angular_momentum[0])
        if l0 == 0.0 or not np.isfinite(l0):
            return None
        value = float(np.max(np.abs(self.angular_momentum - l0)) / abs(l0))
        return value if np.isfinite(value) else None

    def to_dict(self) -> dict[str, Any]:
        idx = sample_indices(len(self.time), self.config.sample_limit)
        return {
            "model": "reduced-mass",
            "config": self.config.to_dict(),
            "solver": self.config.solver,
            "solverLabel": SOLVER_LABELS[self.config.solver],
            "steps": int(len(self.time) - 1),
            "runtimeMs": self.runtime_ms,
            "terminated": self.terminated,
            "sampled": int(len(idx)),
            "reducedMass": self.config.reduced_mass,
            "totalMass": self.config.total_mass,
            "energyDrift": self.energy_drift(),
            "angularMomentumDrift": self.angular_momentum_drift(),
            "elementsInitial": self.elements_initial.to_dict(),
            "elementsFinal": self.elements_final.to_dict(),
            "series": {
                "time": _round_list(self.time[idx]),
                "relative": _round_list(self.r[idx]),
                "relativeSpeed": _round_list(self.speed[idx]),
                "separation": _round_list(self.separation[idx]),
                "energy": _round_list(self.energy[idx]),
                "angularMomentum": _round_list(self.angular_momentum[idx]),
            },
        }


@dataclass
class ComparisonResult:
    config: SimulationConfig
    two_body: TwoBodyResult
    reduced: ReducedMassResult
    time: np.ndarray
    position_difference: np.ndarray
    velocity_difference: np.ndarray
    statistics: dict[str, float]
    runtime_ms: float

    def to_dict(self) -> dict[str, Any]:
        idx = sample_indices(len(self.time), self.config.sample_limit)
        return {
            "config": self.config.to_dict(),
            "statistics": self.statistics,
            "runtimeMs": self.runtime_ms,
            "reducedMass": self.config.reduced_mass,
            "totalMass": self.config.total_mass,
            "elements": self.two_body.elements_initial.to_dict(),
            "series": {
                "time": _round_list(self.time[idx]),
                "originalRelative": _round_list(self.two_body.relative[idx]),
                "reducedRelative": _round_list(self.reduced.r[idx]),
                "positionDifference": _round_list(self.position_difference[idx]),
                "velocityDifference": _round_list(self.velocity_difference[idx]),
            },
            "twoBody": {
                "energyDrift": self.two_body.energy_drift(),
                "angularMomentumDrift": self.two_body.angular_momentum_drift(),
            },
            "reducedMassModel": {
                "energyDrift": self.reduced.energy_drift(),
                "angularMomentumDrift": self.reduced.angular_momentum_drift(),
            },
        }


# ---------------------------------------------------------------------------
# Simulation drivers
# ---------------------------------------------------------------------------
def simulate_two_body(config: SimulationConfig) -> TwoBodyResult:
    """Integrate the full two-body system."""
    system = TwoBodySystem(config.m1, config.m2, config.G)
    grid = config.time_grid()
    y0 = np.array([*config.r1, *config.r2, *config.v1, *config.v2], dtype=float)

    def stop(state: np.ndarray) -> bool:
        if config.collision_radius <= 0.0:
            return False
        return separation(state[0:2], state[2:4]) <= config.collision_radius

    started = time.perf_counter()
    states, steps, terminated = solve(
        system.derivative,
        y0,
        grid,
        config.solver,
        accel=system.acceleration,
        rtol=config.rtol,
        atol=config.atol,
        stop=stop,
    )
    runtime_ms = (time.perf_counter() - started) * 1e3

    r1 = states[:, 0:2]
    r2 = states[:, 2:4]
    v1 = states[:, 4:6]
    v2 = states[:, 6:8]
    energy = np.array(
        [
            mechanical_energy(config.m1, config.m2, r1[i], v1[i], r2[i], v2[i], config.G)
            for i in range(states.shape[0])
        ]
    )
    momentum = np.array(
        [
            angular_momentum(config.m1, r1[i], v1[i], config.m2, r2[i], v2[i])
            for i in range(states.shape[0])
        ]
    )

    elements_initial = orbital_elements(config.m1, config.m2, r1[0] - r2[0], v1[0] - v2[0], config.G)
    elements_final = orbital_elements(config.m1, config.m2, r1[-1] - r2[-1], v1[-1] - v2[-1], config.G)

    return TwoBodyResult(
        time=grid[: states.shape[0]],
        r1=r1,
        v1=v1,
        r2=r2,
        v2=v2,
        config=config,
        energy=energy,
        angular_momentum=momentum,
        terminated=terminated,
        runtime_ms=runtime_ms,
        elements_initial=elements_initial,
        elements_final=elements_final,
        metadata={"acceptedSteps": steps},
    )


def simulate_reduced_mass(config: SimulationConfig) -> ReducedMassResult:
    """Integrate the equivalent one-body problem in relative coordinates."""
    system = ReducedMassSystem(config.m1, config.m2, config.G)
    grid = config.time_grid()
    r0 = relative_position(config.r1, config.r2)
    v0 = relative_velocity(config.v1, config.v2)
    y0 = np.array([*r0, *v0], dtype=float)
    mu = config.reduced_mass

    def stop(state: np.ndarray) -> bool:
        if config.collision_radius <= 0.0:
            return False
        return float(np.linalg.norm(state[0:2])) <= config.collision_radius

    started = time.perf_counter()
    states, _steps, terminated = solve(
        system.derivative,
        y0,
        grid,
        config.solver,
        accel=system.acceleration,
        rtol=config.rtol,
        atol=config.atol,
        stop=stop,
    )
    runtime_ms = (time.perf_counter() - started) * 1e3

    r = states[:, 0:2]
    v = states[:, 2:4]
    energy = np.array([0.5 * mu * float(v[i] @ v[i]) - config.G * config.m1 * config.m2 / float(np.linalg.norm(r[i])) for i in range(states.shape[0])])
    momentum = np.array([relative_angular_momentum(mu, r[i], v[i]) for i in range(states.shape[0])])

    return ReducedMassResult(
        time=grid[: states.shape[0]],
        r=r,
        v=v,
        config=config,
        energy=energy,
        angular_momentum=momentum,
        terminated=terminated,
        runtime_ms=runtime_ms,
        elements_initial=orbital_elements(config.m1, config.m2, r[0], v[0], config.G),
        elements_final=orbital_elements(config.m1, config.m2, r[-1], v[-1], config.G),
    )


def compare_models(config: SimulationConfig) -> ComparisonResult:
    """Run both models on identical initial conditions and quantify the difference.

    The two trajectories are produced on the same time grid.  A linear
    interpolation is applied as a safety net so that adaptive solvers, which
    may return a slightly different number of accepted points, are still
    compared on a common temporal support.
    """
    started = time.perf_counter()
    two_body = simulate_two_body(config)
    reduced = simulate_reduced_mass(config)
    runtime_ms = (time.perf_counter() - started) * 1e3

    common = np.linspace(0.0, min(two_body.time[-1], reduced.time[-1]), min(len(two_body.time), len(reduced.time)))
    original = _interpolate(two_body.time, two_body.relative, common)
    original_v = _interpolate(two_body.time, two_body.v1 - two_body.v2, common)
    reduced_r = _interpolate(reduced.time, reduced.r, common)
    reduced_v = _interpolate(reduced.time, reduced.v, common)

    position_difference = np.linalg.norm(original - reduced_r, axis=1)
    velocity_difference = np.linalg.norm(original_v - reduced_v, axis=1)

    statistics = {
        "maxPositionDifference": float(np.max(position_difference)),
        "meanPositionDifference": float(np.mean(position_difference)),
        "finalPositionDifference": float(position_difference[-1]),
        "maxVelocityDifference": float(np.max(velocity_difference)),
        "meanVelocityDifference": float(np.mean(velocity_difference)),
        "finalVelocityDifference": float(velocity_difference[-1]),
        "relativePositionDifference": float(np.max(position_difference) / max(np.max(np.linalg.norm(original, axis=1)), 1e-300)),
        "samples": int(len(sample_indices(len(common), config.sample_limit))),
    }

    return ComparisonResult(
        config=config,
        two_body=two_body,
        reduced=reduced,
        time=common,
        position_difference=position_difference,
        velocity_difference=velocity_difference,
        statistics=statistics,
        runtime_ms=runtime_ms,
    )


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _interpolate(source_time: np.ndarray, values: np.ndarray, target_time: np.ndarray) -> np.ndarray:
    """Linearly interpolate an ``(n, d)`` series onto a new time grid."""
    if values.ndim == 1:
        return np.interp(target_time, source_time, values)
    return np.column_stack([np.interp(target_time, source_time, values[:, k]) for k in range(values.shape[1])])


def _round_list(values: np.ndarray, decimals: int = 9) -> list:
    """Convert an array to nested JSON-safe lists with limited precision."""
    arr = np.asarray(values, dtype=float)
    if arr.ndim == 1:
        return [float(f"{x:.{decimals}g}") for x in arr]
    return [[float(f"{x:.{decimals}g}") for x in row] for row in arr]


def sample_indices(length: int, limit: int) -> np.ndarray:
    """Return evenly spaced indices that keep at most ``limit`` samples."""
    if limit >= length:
        return np.arange(length)
    return np.unique(np.linspace(0, length - 1, limit).round().astype(int))


def energy_series(two_body: TwoBodyResult, relative: bool = False) -> np.ndarray:
    """Return the energy series of a completed run."""
    if relative:
        mu = two_body.config.reduced_mass
        return np.array(
            [
                0.5 * mu * float(two_body.relative_velocity_series[i] @ two_body.relative_velocity_series[i])
                - two_body.config.G * two_body.config.m1 * two_body.config.m2 / two_body.separation[i]
                for i in range(len(two_body.time))
            ]
        )
    return two_body.energy
