"""Fixed-step and adaptive numerical integrators.

Every solver shares the same interface: given a right-hand side ``f(t, y)``
returning ``dy/dt`` and a uniform time grid, return the state history.  The
implementation is intentionally small and explicit so that the algorithms can
be reproduced in the report and audited line by line.
"""

from __future__ import annotations

from typing import Callable

import numpy as np
from scipy.integrate import solve_ivp

Rhs = Callable[[float, np.ndarray], np.ndarray]

SUPPORTED_SOLVERS: tuple[str, ...] = ("euler", "rk4", "verlet", "dop853")

SOLVER_LABELS: dict[str, str] = {
    "euler": "Explicit Euler",
    "rk4": "Classical Runge–Kutta 4",
    "verlet": "Velocity Verlet",
    "dop853": "Dormand–Prince 8(5,3)",
}


class SolverError(ValueError):
    """Raised when a solver name or setting is not supported."""


def _check_solver(name: str) -> str:
    key = name.strip().lower()
    if key not in SUPPORTED_SOLVERS:
        raise SolverError(f"Unsupported solver '{name}'. Choose one of {', '.join(SUPPORTED_SOLVERS)}.")
    return key


def integrate_fixed_step(
    f: Rhs,
    y0: np.ndarray,
    t: np.ndarray,
    method: str,
    accel: Callable[[np.ndarray], np.ndarray] | None = None,
    stop: Callable[[np.ndarray], bool] | None = None,
) -> tuple[np.ndarray, int, bool]:
    """Integrate ``dy/dt = f(t, y)`` on the uniform grid ``t``.

    Parameters
    ----------
    f:
        Right-hand side of the first-order system.
    y0:
        Initial state.
    t:
        Uniform time grid including ``t[0]``.
    method:
        One of ``euler``, ``rk4`` or ``verlet``.
    accel:
        Position-based acceleration, required by ``verlet`` only.
    stop:
        Optional early-termination predicate evaluated on each accepted state.

    Returns
    -------
    states, accepted_steps, terminated
        ``states`` has shape ``(k, n)`` where ``k`` may be smaller than
        ``len(t)`` when ``stop`` fired.
    """
    key = _check_solver(method)
    if key == "dop853":
        raise SolverError("Use integrate_adaptive for the DOP853 method.")
    if key == "verlet" and accel is None:
        raise SolverError("Velocity Verlet requires a position-based acceleration function.")

    n_steps = len(t) - 1
    if n_steps <= 0:
        raise SolverError("The time grid must contain at least two points.")

    states = np.empty((len(t), len(y0)), dtype=float)
    states[0] = y0
    y = np.array(y0, dtype=float)
    terminated = False
    accepted = 0

    for step in range(n_steps):
        h = float(t[step + 1] - t[step])
        if key == "euler":
            y = y + h * f(float(t[step]), y)
        elif key == "rk4":
            k1 = f(float(t[step]), y)
            k2 = f(float(t[step]) + 0.5 * h, y + 0.5 * h * k1)
            k3 = f(float(t[step]) + 0.5 * h, y + 0.5 * h * k2)
            k4 = f(float(t[step]) + h, y + h * k3)
            y = y + (h / 6.0) * (k1 + 2.0 * k2 + 2.0 * k3 + k4)
        else:  # velocity Verlet
            half = len(y) // 2
            a0 = accel(y)
            y[:half] = y[:half] + h * y[half:] + 0.5 * h * h * a0
            a1 = accel(y)
            y[half:] = y[half:] + 0.5 * h * (a0 + a1)

        accepted = step + 1
        states[accepted] = y
        if stop is not None and stop(y):
            terminated = True
            break

    return states[: accepted + 1], accepted, terminated


def integrate_adaptive(
    f: Rhs,
    y0: np.ndarray,
    t: np.ndarray,
    rtol: float = 1e-10,
    atol: float = 1e-12,
    stop: Callable[[np.ndarray], bool] | None = None,
) -> tuple[np.ndarray, int, bool]:
    """Integrate with SciPy's DOP853 solver and return states on the grid ``t``."""
    if len(t) < 2:
        raise SolverError("The time grid must contain at least two points.")
    t0, t1 = float(t[0]), float(t[-1])
    if t1 <= t0:
        raise SolverError("The final time must be greater than the initial time.")

    def rhs(_time: float, state: np.ndarray) -> np.ndarray:
        return f(_time, state)

    events = None
    if stop is not None:
        def event(_time: float, state: np.ndarray) -> float:
            return -1.0 if stop(state) else 1.0

        event.terminal = True  # type: ignore[attr-defined]
        event.direction = -1  # type: ignore[attr-defined]
        events = event

    solution = solve_ivp(
        rhs,
        (t0, t1),
        y0,
        method="DOP853",
        t_eval=t,
        rtol=rtol,
        atol=atol,
        events=events,
        dense_output=False,
    )
    if solution.status < 0:
        raise SolverError(f"Adaptive integration failed: {solution.message}")

    states = solution.y.T
    terminated = bool(events is not None and solution.t_events and len(solution.t_events[0]) > 0)
    if terminated and len(solution.t_events[0]) > 0:
        t_stop = float(solution.t_events[0][0])
        keep = int(np.searchsorted(solution.t, t_stop, side="right"))
        states = states[:keep]
    return states, max(0, states.shape[0] - 1), terminated


def solve(
    f: Rhs,
    y0: np.ndarray,
    t: np.ndarray,
    method: str,
    accel: Callable[[np.ndarray], np.ndarray] | None = None,
    rtol: float = 1e-10,
    atol: float = 1e-12,
    stop: Callable[[np.ndarray], bool] | None = None,
) -> tuple[np.ndarray, int, bool]:
    """Dispatch to the fixed-step or adaptive integrator."""
    key = _check_solver(method)
    if key == "dop853":
        return integrate_adaptive(f, y0, t, rtol=rtol, atol=atol, stop=stop)
    return integrate_fixed_step(f, y0, t, key, accel=accel, stop=stop)


def convergence_order(errors: list[float], steps: list[float]) -> float:
    """Estimate the observed order of accuracy from two consecutive refinements.

    ``errors`` and ``steps`` must be ordered from the coarsest to the finest
    grid.  The returned value is the mean local slope of ``log(error)`` against
    ``log(step)``.
    """
    if len(errors) != len(steps) or len(errors) < 2:
        raise SolverError("At least two error/step pairs are required.")
    e = np.asarray(errors, dtype=float)
    h = np.asarray(steps, dtype=float)
    valid = (e > 0.0) & (h > 0.0)
    if valid.sum() < 2:
        raise SolverError("Not enough positive error values to estimate an order.")
    slopes = np.diff(np.log(e[valid])) / np.diff(np.log(h[valid]))
    return float(np.mean(slopes))
