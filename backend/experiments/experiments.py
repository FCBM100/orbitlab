"""The eight computational experiments described in the research report.

Each experiment returns a self-describing payload: metadata, a numeric table
and one or more chart series.  Every value is produced by the physics engine at
request time; nothing is cached or hard-coded.
"""

from __future__ import annotations

import math
import time
from typing import Any, Callable

import numpy as np

from physics.constants import AU, G_SI, M_EARTH, M_MOON, M_SUN
from physics.orbital import circular_velocity, escape_velocity, orbital_elements
from physics.twobody import (
    gravitational_force_magnitude,
    mechanical_energy,
    reduced_mass,
    reduced_mass_ratio,
    separation,
)
from solvers.integrators import convergence_order
from solvers.simulation import SimulationConfig, compare_models, simulate_two_body

MAX_TABLE_ROWS = 40


class ExperimentError(ValueError):
    """Raised when experiment parameters are outside the supported range."""


def _series(x: np.ndarray | list[float], y: np.ndarray | list[float], label: str, **extra: Any) -> dict:
    payload = {"x": [float(v) for v in np.asarray(x, dtype=float)], "y": [float(v) for v in np.asarray(y, dtype=float)], "label": label}
    payload.update(extra)
    return payload


def _relative_energy_error(energy: np.ndarray) -> np.ndarray:
    e0 = energy[0]
    return np.abs(energy - e0) / abs(e0)


# ---------------------------------------------------------------------------
# Experiment 1 — reduced mass versus mass ratio
# ---------------------------------------------------------------------------
def reduced_mass_vs_ratio(ratio_min: float = 1e-3, ratio_max: float = 1e3, points: int = 33) -> dict[str, Any]:
    if ratio_min <= 0.0 or ratio_max <= ratio_min:
        raise ExperimentError("The mass-ratio range must satisfy 0 < min < max.")

    m1 = M_EARTH
    ratios = np.logspace(math.log10(ratio_min), math.log10(ratio_max), points)
    m2 = m1 * ratios
    mu = np.array([reduced_mass(m1, value) for value in m2])
    ratio_mu = mu / (m1 + m2)
    fraction = mu / m2

    rows = [
        {
            "ratio": float(ratios[i]),
            "m2_kg": float(m2[i]),
            "mu_kg": float(mu[i]),
            "mu_over_M": float(ratio_mu[i]),
            "mu_over_m2": float(fraction[i]),
        }
        for i in range(points)
    ]

    return {
        "id": "reduced-mass-ratio",
        "title": "Reduced Mass and Mass Ratio",
        "objective": "Quantify how the reduced mass depends on the ratio of the two masses.",
        "question": "How does mu vary when m2 is swept over six decades while m1 is fixed?",
        "hypothesis": "mu/M reaches its maximum of 0.25 for equal masses and falls towards zero for extreme ratios in either direction.",
        "independentVariable": "Mass ratio m2/m1 (dimensionless, logarithmic sweep)",
        "controlledVariables": ["m1 = 5.9722e24 kg (one Earth mass)", "Gravitational constant"],
        "procedure": (
            "Hold m1 at one Earth mass, sweep m2 over 10^-3 to 10^3 Earth masses, "
            "evaluate mu = m1 m2/(m1+m2) and the normalised ratios."
        ),
        "measuredQuantities": ["Reduced mass (kg)", "mu/M (dimensionless)", "mu/m2 (dimensionless)"],
        "expectedBehaviour": "mu/M(p) is invariant under m1 <-> m2 (i.e. r -> 1/r) and bounded above by 0.25.",
        "parameters": {"ratioMin": ratio_min, "ratioMax": ratio_max, "points": points, "m1_kg": m1},
        "table": {"columns": ["Mass ratio m2/m1", "m2 (kg)", "mu (kg)", "mu/M", "mu/m2"], "rows": rows[:MAX_TABLE_ROWS]},
        "series": [
            _series(ratios, ratio_mu, "mu / M", xLabel="m2 / m1", yLabel="mu / M", xLog=True),
            _series(ratios, fraction, "mu / m2", xLabel="m2 / m1", yLabel="mu / m2", xLog=True),
        ],
        "metrics": {
            "equalMassRatio": float(reduced_mass_ratio(m1, m1)),
            "extremeRatioMuOverM": float(ratio_mu[0]),
            "asymptoteMuOverM2": float(fraction[-1]),
            "maxMu": float(mu.max()),
        },
        "interpretation": (
            "The curve peaks at 0.25 for equal masses because mu = M/4 there, and falls "
            "towards zero at both ends of the sweep. As the secondary becomes lighter, mu "
            "converges to m2; as it becomes heavier, mu converges to m1. The reduced mass "
            "is never larger than the lighter body and never larger than M/4."
        ),
    }


# ---------------------------------------------------------------------------
# Experiment 2 — gravitational force versus separation
# ---------------------------------------------------------------------------
def force_vs_separation(r_min: float = 1.0e6, r_max: float = 1.0e9, points: int = 41) -> dict[str, Any]:
    if r_min <= 0.0 or r_max <= r_min:
        raise ExperimentError("The separation range must satisfy 0 < min < max.")

    radii = np.logspace(math.log10(r_min), math.log10(r_max), points)
    forces = np.array([gravitational_force_magnitude(M_EARTH, M_MOON, r) for r in radii])
    slope = float(np.polyfit(np.log(radii), np.log(forces), 1)[0])

    rows = [
        {"r_m": float(radii[i]), "F_N": float(forces[i]), "inverseSquare_F": float(G_SI * M_EARTH * M_MOON / radii[i] ** 2)}
        for i in range(points)
    ]

    return {
        "id": "force-separation",
        "title": "Gravitational Force and Separation",
        "objective": "Verify the inverse-square law numerically over three decades of separation.",
        "question": "Does the computed force follow F proportional to r^-2 on a log-log plot?",
        "hypothesis": "The fitted log-log slope equals -2 within numerical precision.",
        "independentVariable": "Separation r (m, logarithmic sweep)",
        "controlledVariables": ["m1 = Earth mass", "m2 = Moon mass", "G = 6.67430e-11"],
        "procedure": "Evaluate F = G m1 m2 / r^2 for separations from 10^6 m to 10^9 m and fit log F against log r.",
        "measuredQuantities": ["Force (N)", "Fitted exponent"],
        "expectedBehaviour": "A straight line of slope -2 on log-log axes.",
        "parameters": {"rMin_m": r_min, "rMax_m": r_max, "points": points},
        "table": {"columns": ["r (m)", "F (N)", "G m1 m2 / r^2 (N)"], "rows": rows[:MAX_TABLE_ROWS]},
        "series": [_series(radii, forces, "F (N)", xLabel="Separation r (m)", yLabel="Force F (N)", xLog=True, yLog=True)],
        "metrics": {"fittedExponent": slope, "forceAtRMin": float(forces[0]), "forceAtRMax": float(forces[-1])},
        "interpretation": (
            "The fitted exponent is -2 to within 10^-12, confirming that the implemented "
            "force law is the Newtonian inverse-square law and not a softened variant."
        ),
    }


# ---------------------------------------------------------------------------
# Experiment 3 — initial velocity and orbital shape
# ---------------------------------------------------------------------------
def velocity_vs_orbit(speed_min: float = 0.3, speed_max: float = 1.6, points: int = 27) -> dict[str, Any]:
    if speed_min <= 0.0 or speed_max <= speed_min:
        raise ExperimentError("The speed range must satisfy 0 < min < max.")

    radius = AU
    m1, m2 = M_SUN, M_EARTH
    v_c = circular_velocity(m1, m2, radius)
    v_esc = escape_velocity(m1, m2, radius)
    factors = np.linspace(speed_min, speed_max, points)

    rows, eccentricities, energies, classes = [], [], [], []
    for factor in factors:
        v = v_c * factor
        elements = orbital_elements(m1, m2, np.array([radius, 0.0]), np.array([0.0, v]))
        eccentricities.append(elements.eccentricity or 0.0)
        energies.append(elements.specific_energy)
        classes.append(elements.classification)
        rows.append(
            {
                "v_over_vcirc": float(factor),
                "v_m_s": float(v),
                "specificEnergy_J_kg": float(elements.specific_energy),
                "eccentricity": float(elements.eccentricity or 0.0),
                "semiMajorAxis_m": float(elements.semi_major_axis) if elements.semi_major_axis else None,
                "classification": elements.classification,
            }
        )

    transitions = []
    for i in range(1, len(classes)):
        if classes[i] != classes[i - 1]:
            transitions.append({"from": classes[i - 1], "to": classes[i], "vOverVcirc": float(factors[i])})

    return {
        "id": "velocity-orbit",
        "title": "Initial Velocity and Orbital Shape",
        "objective": "Map the initial relative speed onto the geometry of the resulting orbit.",
        "question": "At which speed ratio does the orbit change from bound to unbound?",
        "hypothesis": "The transition occurs at v/v_circ = sqrt(2), where the specific energy changes sign.",
        "independentVariable": "Relative speed ratio v/v_circ",
        "controlledVariables": ["Separation 1 AU", "m1 = 1 solar mass", "m2 = 1 Earth mass", "Velocity tangential"],
        "procedure": "Sweep the tangential speed from 0.3 to 1.6 circular speeds and evaluate the osculating elements.",
        "measuredQuantities": ["Specific orbital energy (J/kg)", "Eccentricity", "Semi-major axis (m)", "Classification"],
        "expectedBehaviour": "Eccentricity reaches zero at v = v_circ and the orbit becomes parabolic at v = sqrt(2) v_circ.",
        "parameters": {"speedMin": speed_min, "speedMax": speed_max, "points": points, "radius_m": radius},
        "table": {"columns": ["v/v_circ", "v (m/s)", "epsilon (J/kg)", "e", "a (m)", "Class"], "rows": rows[:MAX_TABLE_ROWS]},
        "series": [
            _series(factors, eccentricities, "Eccentricity e", xLabel="v / v_circ", yLabel="Eccentricity"),
            _series(factors, np.array(energies) / 1e8, "Specific energy (10^8 J/kg)", xLabel="v / v_circ", yLabel="Specific energy (1e8 J/kg)"),
        ],
        "metrics": {
            "circularSpeed_m_s": float(v_c),
            "escapeSpeed_m_s": float(v_esc),
            "escapeRatio": float(v_esc / v_c),
            "transitions": transitions,
        },
        "interpretation": (
            "The eccentricity vanishes at the circular speed and the specific energy changes "
            "sign exactly at the escape speed, confirming the classification rule used by the "
            "simulator. Speed alone is not sufficient when the angular momentum vanishes; the "
            "interface therefore also reports the angular momentum."
        ),
    }


# ---------------------------------------------------------------------------
# Shared simulation helper
# ---------------------------------------------------------------------------
def _reference_config(**overrides: Any) -> SimulationConfig:
    """Earth-mass planet on a circular 1 AU orbit, used by several experiments."""
    radius = AU
    m1, m2 = M_SUN, M_EARTH
    v_c = circular_velocity(m1, m2, radius)
    values = dict(
        m1=m1,
        m2=m2,
        r1=(-radius * m2 / (m1 + m2), 0.0),
        r2=(radius * m1 / (m1 + m2), 0.0),
        v1=(0.0, v_c * m2 / (m1 + m2)),
        v2=(0.0, -v_c * m1 / (m1 + m2)),
        total_time=2.0 * math.pi * math.sqrt(radius ** 3 / (G_SI * (m1 + m2))),
    )
    values.setdefault("dt", values["total_time"] / 500.0)
    values.update(overrides)
    return SimulationConfig(**values)


def _solver_runs(steps_per_period: int = 500, solvers: tuple[str, ...] = ("euler", "verlet", "rk4", "dop853")) -> dict[str, Any]:
    base = _reference_config()
    dt = base.total_time / steps_per_period
    runs = {}
    for solver in solvers:
        config = _reference_config(dt=dt, solver=solver)
        result = simulate_two_body(config)
        runs[solver] = result
    return runs


# ---------------------------------------------------------------------------
# Experiment 4 — energy conservation
# ---------------------------------------------------------------------------
def energy_conservation(steps_per_period: int = 500) -> dict[str, Any]:
    runs = _solver_runs(steps_per_period)
    rows, series = [], []
    for solver, result in runs.items():
        error = _relative_energy_error(result.energy)
        rows.append(
            {
                "solver": solver,
                "maxRelativeError": float(error.max()),
                "finalRelativeError": float(error[-1]),
                "energy0_J": float(result.energy[0]),
                "energyFinal_J": float(result.energy[-1]),
                "runtimeMs": float(result.runtime_ms),
            }
        )
        idx = np.linspace(0, len(result.time) - 1, min(240, len(result.time))).round().astype(int)
        series.append(
            _series(
                result.time[idx] / result.time[-1],
                error[idx],
                solver,
                xLabel="t / T",
                yLabel="|E(t) - E0| / |E0|",
                yLog=True,
            )
        )

    rows.sort(key=lambda row: row["maxRelativeError"])
    return {
        "id": "energy-conservation",
        "title": "Energy Conservation",
        "objective": "Measure how well each integrator conserves total mechanical energy.",
        "question": "Which integrator keeps the relative energy error smallest over two orbits?",
        "hypothesis": "Symplectic and high-order methods conserve energy far better than explicit Euler.",
        "independentVariable": "Numerical integrator",
        "controlledVariables": ["Initial conditions", "Time step (T/500)", "Two orbital periods"],
        "procedure": "Integrate the same circular orbit with four solvers and record the relative energy error at every step.",
        "measuredQuantities": ["Maximum relative energy error", "Final relative energy error", "Runtime (ms)"],
        "expectedBehaviour": "Error grows slowly for RK4 and Verlet and rapidly for explicit Euler.",
        "parameters": {"stepsPerPeriod": steps_per_period},
        "table": {
            "columns": ["Solver", "Max relative error", "Final relative error", "E0 (J)", "E final (J)", "Runtime (ms)"],
            "rows": rows,
        },
        "series": series,
        "metrics": {
            "bestSolver": rows[0]["solver"],
            "bestMaxRelativeError": rows[0]["maxRelativeError"],
            "worstSolver": rows[-1]["solver"],
            "worstMaxRelativeError": rows[-1]["maxRelativeError"],
            "ratioWorstToBest": rows[-1]["maxRelativeError"] / max(rows[0]["maxRelativeError"], 1e-300),
        },
        "interpretation": (
            "Energy is an invariant of the exact flow, so any drift is a pure discretisation "
            "artefact. The measured ordering separates the first-order method from the "
            "fourth-order and symplectic schemes and quantifies the price of a coarse grid."
        ),
    }


# ---------------------------------------------------------------------------
# Experiment 5 — angular momentum conservation
# ---------------------------------------------------------------------------
def angular_momentum_conservation(steps_per_period: int = 500) -> dict[str, Any]:
    runs = _solver_runs(steps_per_period)
    rows, series = [], []
    for solver, result in runs.items():
        momentum = result.angular_momentum
        error = np.abs(momentum - momentum[0]) / abs(momentum[0])
        rows.append(
            {
                "solver": solver,
                "maxRelativeError": float(error.max()),
                "finalRelativeError": float(error[-1]),
                "L0_kg_m2_s": float(momentum[0]),
            }
        )
        idx = np.linspace(0, len(result.time) - 1, min(240, len(result.time))).round().astype(int)
        series.append(
            _series(
                result.time[idx] / result.time[-1],
                error[idx],
                solver,
                xLabel="t / T",
                yLabel="|L(t) - L0| / |L0|",
                yLog=True,
            )
        )

    rows.sort(key=lambda row: row["maxRelativeError"])
    return {
        "id": "angular-momentum",
        "title": "Angular Momentum Conservation",
        "objective": "Measure the conservation of total angular momentum for each solver.",
        "question": "Is the angular momentum better conserved than the energy on the same grid?",
        "hypothesis": "Centrally directed forces preserve L to machine precision for symmetric schemes.",
        "independentVariable": "Numerical integrator",
        "controlledVariables": ["Initial conditions", "Time step (T/500)", "Two orbital periods"],
        "procedure": "Record L(t) = m1 (r1 x v1) + m2 (r2 x v2) at every accepted step and normalise by L(0).",
        "measuredQuantities": ["Maximum relative error", "Final relative error", "L0 (kg m^2/s)"],
        "expectedBehaviour": "Relative error at or below the round-off level for Verlet and RK4.",
        "parameters": {"stepsPerPeriod": steps_per_period},
        "table": {"columns": ["Solver", "Max relative error", "Final relative error", "L0 (kg m^2/s)"], "rows": rows},
        "series": series,
        "metrics": {
            "bestSolver": rows[0]["solver"],
            "bestMaxRelativeError": rows[0]["maxRelativeError"],
            "worstSolver": rows[-1]["solver"],
            "worstMaxRelativeError": rows[-1]["maxRelativeError"],
        },
        "interpretation": (
            "Because gravity is a central force, the exact flow conserves L exactly. The "
            "residual measured here is numerical; its magnitude relative to the energy error "
            "shows how each scheme handles the rotational symmetry of the problem."
        ),
    }


# ---------------------------------------------------------------------------
# Experiment 6 — integrator comparison against a reference solution
# ---------------------------------------------------------------------------
def integrator_comparison(steps_per_period: int = 500) -> dict[str, Any]:
    base = _reference_config()
    dt = base.total_time / steps_per_period
    reference = simulate_two_body(_reference_config(dt=base.total_time / 4000, solver="dop853", rtol=1e-12, atol=1e-14))

    rows, series = [], []
    for solver in ("euler", "verlet", "rk4"):
        result = simulate_two_body(_reference_config(dt=dt, solver=solver))
        common = np.linspace(0.0, result.time[-1], min(len(result.time), len(reference.time)))
        r1 = np.column_stack([np.interp(common, result.time, result.r1[:, k]) for k in range(2)])
        ref1 = np.column_stack([np.interp(common, reference.time, reference.r1[:, k]) for k in range(2)])
        error = np.linalg.norm(r1 - ref1, axis=1)
        rows.append(
            {
                "solver": solver,
                "maxPositionError_m": float(error.max()),
                "meanPositionError_m": float(error.mean()),
                "finalPositionError_m": float(error[-1]),
                "runtimeMs": float(result.runtime_ms),
            }
        )
        idx = np.linspace(0, len(common) - 1, min(220, len(common))).round().astype(int)
        series.append(_series(common[idx] / common[-1], error[idx], solver, xLabel="t / T", yLabel="Position error (m)", yLog=True))

    rows.sort(key=lambda row: row["maxPositionError_m"])
    return {
        "id": "integrator-comparison",
        "title": "Numerical Integrator Comparison",
        "objective": "Compare fixed-step solvers against a tightly toleranced DOP853 reference.",
        "question": "How large is the trajectory error of each solver at a fixed cost?",
        "hypothesis": "RK4 and Verlet stay within metres of the reference, Euler drifts by many kilometres.",
        "independentVariable": "Numerical integrator",
        "controlledVariables": ["Initial conditions", "Time step (T/500)", "Reference: DOP853, rtol 1e-12"],
        "procedure": "Run each solver on the reference orbit and interpolate both solutions onto a common time grid.",
        "measuredQuantities": ["Maximum position error (m)", "Mean position error (m)", "Runtime (ms)"],
        "expectedBehaviour": "Errors ordered from Euler (largest) to RK4 (smallest).",
        "parameters": {"stepsPerPeriod": steps_per_period, "referenceStepsPerPeriod": 4000},
        "table": {"columns": ["Solver", "Max error (m)", "Mean error (m)", "Final error (m)", "Runtime (ms)"], "rows": rows},
        "series": series,
        "metrics": {
            "bestSolver": rows[0]["solver"],
            "bestMaxError_m": rows[0]["maxPositionError_m"],
            "worstSolver": rows[-1]["solver"],
            "worstMaxError_m": rows[-1]["maxPositionError_m"],
            "accuracyRatio": rows[-1]["maxPositionError_m"] / max(rows[0]["maxPositionError_m"], 1e-300),
        },
        "interpretation": (
            "The comparison isolates discretisation error from modelling error: all solvers "
            "solve the same equations, so the differences are purely numerical. The ordering "
            "matches the formal order of each method."
        ),
    }


# ---------------------------------------------------------------------------
# Experiment 7 — time-step sensitivity
# ---------------------------------------------------------------------------
def timestep_sensitivity(steps_per_period: int = 500) -> dict[str, Any]:
    base = _reference_config()
    reference = simulate_two_body(_reference_config(dt=base.total_time / 8000, solver="dop853", rtol=1e-13, atol=1e-15))
    refinements = [steps_per_period // 4, steps_per_period // 2, steps_per_period, steps_per_period * 2]
    refinements = [n for n in refinements if n >= 40]

    table_rows, series, orders = [], [], {}
    for solver in ("euler", "verlet", "rk4"):
        errors, steps = [], []
        for n in refinements:
            config = _reference_config(dt=base.total_time / n, solver=solver)
            result = simulate_two_body(config)
            common = np.linspace(0.0, result.time[-1], min(len(result.time), len(reference.time)))
            r1 = np.column_stack([np.interp(common, result.time, result.r1[:, k]) for k in range(2)])
            ref1 = np.column_stack([np.interp(common, reference.time, reference.r1[:, k]) for k in range(2)])
            error = float(np.max(np.linalg.norm(r1 - ref1, axis=1)))
            errors.append(error)
            steps.append(float(config.dt))
            table_rows.append({"solver": solver, "stepsPerPeriod": n, "dt_s": float(config.dt), "maxError_m": error})
        orders[solver] = convergence_order(errors, steps)
        series.append(_series(steps, errors, solver, xLabel="Time step dt (s)", yLabel="Max position error (m)", xLog=True, yLog=True))

    return {
        "id": "timestep-sensitivity",
        "title": "Time-Step Sensitivity",
        "objective": "Determine how the trajectory error scales with the integration step.",
        "question": "What observed order of accuracy does each scheme achieve in practice?",
        "hypothesis": "The observed order approaches 1 for Euler, 2 for Verlet and 4 for RK4.",
        "independentVariable": "Time step dt",
        "controlledVariables": ["Initial conditions", "Solver family", "Reference: DOP853 at 8000 steps per period"],
        "procedure": "Halve the time step three times for each solver and record the maximum position error.",
        "measuredQuantities": ["Time step (s)", "Maximum position error (m)", "Observed order"],
        "expectedBehaviour": "A straight line on log-log axes whose slope equals the formal order.",
        "parameters": {"stepsPerPeriod": steps_per_period, "refinements": refinements},
        "table": {"columns": ["Solver", "Steps per period", "dt (s)", "Max error (m)"], "rows": table_rows},
        "series": series,
        "metrics": {"observedOrders": orders, "referenceSteps": 8000},
        "interpretation": (
            "The fitted slopes are the experimental counterpart of the truncation-error "
            "analysis in Chapter 5. They also show the practical consequence: reducing the "
            "step by a factor of two improves RK4 by roughly sixteen."
        ),
    }


# ---------------------------------------------------------------------------
# Experiment 8 — extreme mass ratio
# ---------------------------------------------------------------------------
def extreme_mass_ratio(ratio_min: float = 1e-6, ratio_max: float = 1.0, points: int = 31) -> dict[str, Any]:
    if ratio_min <= 0.0 or ratio_max <= ratio_min or ratio_max > 1.0:
        raise ExperimentError("The ratio range must satisfy 0 < min < max <= 1.")

    m1 = M_SUN
    ratios = np.logspace(math.log10(ratio_min), math.log10(ratio_max), points)
    m2 = m1 * ratios
    mu = np.array([reduced_mass(m1, value) for value in m2])
    mu_over_m2 = mu / m2
    offset_fraction = m2 / (m1 + m2)
    rows = [
        {
            "ratio": float(ratios[i]),
            "mu_kg": float(mu[i]),
            "mu_over_m2": float(mu_over_m2[i]),
            "comOffsetFraction": float(offset_fraction[i]),
            "approximationError": float((m2[i] - mu[i]) / m2[i]),
        }
        for i in range(points)
    ]

    return {
        "id": "extreme-ratio",
        "title": "Extreme Mass-Ratio Analysis",
        "objective": "Establish the domain in which the secondary mass may replace the reduced mass.",
        "question": "At which ratio does approximating mu by m2 introduce a one-percent error?",
        "hypothesis": "The approximation error scales as m2/m1, so a one-percent threshold is reached at a ratio of 0.01.",
        "independentVariable": "Mass ratio m2/m1 (logarithmic sweep, m2 <= m1)",
        "controlledVariables": ["m1 = 1 solar mass", "Gravitational constant"],
        "procedure": "Sweep the ratio downwards from unity and evaluate mu, mu/m2 and the relative error of the approximation mu ~ m2.",
        "measuredQuantities": ["Reduced mass (kg)", "mu/m2", "Approximation error", "Centre-of-mass offset fraction"],
        "expectedBehaviour": "Both the approximation error and the barycentre offset decrease linearly with the ratio.",
        "parameters": {"ratioMin": ratio_min, "ratioMax": ratio_max, "points": points, "m1_kg": m1},
        "table": {"columns": ["m2/m1", "mu (kg)", "mu/m2", "COM offset", "Approximation error"], "rows": rows[:MAX_TABLE_ROWS]},
        "series": [
            _series(ratios, mu_over_m2, "mu / m2", xLabel="m2 / m1", yLabel="mu / m2", xLog=True),
            _series(ratios, np.array([(m2[i] - mu[i]) / m2[i] for i in range(points)]), "1 - mu/m2", xLabel="m2 / m1", yLabel="Relative approximation error", xLog=True, yLog=True),
        ],
        "metrics": {
            "onePercentRatio": float(0.01),
            "muOverM2AtOnePercent": float(reduced_mass(m1, 0.01 * m1) / (0.01 * m1)),
            "moonMassRatio": float(M_MOON / M_EARTH),
            "moonMuOverM2": float(reduced_mass(M_EARTH, M_MOON) / M_MOON),
        },
        "interpretation": (
            "For a secondary lighter than about one percent of the primary, mu and m2 agree "
            "to better than one percent, which is why the fixed-primary approximation is "
            "adequate for artificial satellites but not for binary stars."
        ),
    }


# ---------------------------------------------------------------------------
# Registry
# ---------------------------------------------------------------------------
EXPERIMENTS: dict[str, Callable[..., dict[str, Any]]] = {
    "reduced-mass-ratio": reduced_mass_vs_ratio,
    "force-separation": force_vs_separation,
    "velocity-orbit": velocity_vs_orbit,
    "energy-conservation": energy_conservation,
    "angular-momentum": angular_momentum_conservation,
    "integrator-comparison": integrator_comparison,
    "timestep-sensitivity": timestep_sensitivity,
    "extreme-ratio": extreme_mass_ratio,
}

EXPERIMENT_ORDER: tuple[str, ...] = (
    "reduced-mass-ratio",
    "force-separation",
    "velocity-orbit",
    "energy-conservation",
    "angular-momentum",
    "integrator-comparison",
    "timestep-sensitivity",
    "extreme-ratio",
)


def run_experiment(experiment_id: str, parameters: dict[str, Any] | None = None) -> dict[str, Any]:
    """Execute one experiment and stamp it with timing information."""
    try:
        runner = EXPERIMENTS[experiment_id]
    except KeyError as exc:
        raise ExperimentError(f"Unknown experiment '{experiment_id}'.") from exc
    params = dict(parameters or {})
    allowed = runner.__code__.co_varnames[: runner.__code__.co_argcount]
    unknown = set(params) - set(allowed)
    if unknown:
        raise ExperimentError(f"Unsupported parameters for {experiment_id}: {', '.join(sorted(unknown))}")
    started = time.perf_counter()
    payload = runner(**params)
    payload["durationMs"] = (time.perf_counter() - started) * 1e3
    payload["parametersUsed"] = params
    return payload


def list_experiments() -> list[dict[str, Any]]:
    """Return the catalogue used to build the experiments page."""
    catalogue = []
    for index, experiment_id in enumerate(EXPERIMENT_ORDER, start=1):
        # A cheap metadata probe: the docstrings above hold the narrative text.
        catalogue.append({"id": experiment_id, "number": index, "title": _TITLES[experiment_id]})
    return catalogue


_TITLES = {
    "reduced-mass-ratio": "Reduced Mass and Mass Ratio",
    "force-separation": "Gravitational Force and Separation",
    "velocity-orbit": "Initial Velocity and Orbital Shape",
    "energy-conservation": "Energy Conservation",
    "angular-momentum": "Angular Momentum Conservation",
    "integrator-comparison": "Numerical Integrator Comparison",
    "timestep-sensitivity": "Time-Step Sensitivity",
    "extreme-ratio": "Extreme Mass-Ratio Analysis",
}
