"""Core two-body mechanics.

The module contains the complete set of algebraic relations that the research
report derives analytically: mass properties, the centre-of-mass transform,
the relative-coordinate transform, Newtonian gravitational acceleration,
energy and angular momentum.

Vectors are two-dimensional arrays ``array([x, y])`` in metres and metres per
second.  Keeping the whole engine two-dimensional is a deliberate scope
decision documented in the report (Section 1.6).
"""

from __future__ import annotations

import numpy as np
from numpy.typing import ArrayLike, NDArray

from .constants import G_SI

Vec = NDArray[np.float64]


# ---------------------------------------------------------------------------
# Mass properties
# ---------------------------------------------------------------------------
def reduced_mass(m1: float, m2: float) -> float:
    """Return the reduced mass ``mu = m1*m2/(m1+m2)`` in kg.

    Raises
    ------
    ValueError
        If either mass is not strictly positive.
    """
    if m1 <= 0.0 or m2 <= 0.0:
        raise ValueError("Masses must be strictly positive.")
    return m1 * m2 / (m1 + m2)


def total_mass(m1: float, m2: float) -> float:
    """Return the total mass ``M = m1 + m2`` in kg."""
    if m1 <= 0.0 or m2 <= 0.0:
        raise ValueError("Masses must be strictly positive.")
    return m1 + m2


def reduced_mass_ratio(m1: float, m2: float) -> float:
    """Return ``mu / M``, the fraction of the total mass carried by ``mu``.

    Writing ``r = m2/m1`` gives ``mu/M = r / (1 + r)^2``, which is bounded by
    ``0 < mu/M <= 0.25`` and reaches its maximum ``0.25`` for equal masses
    (``mu = M/4``).  It tends to zero for extreme mass ratios in either
    direction.
    """
    return reduced_mass(m1, m2) / total_mass(m1, m2)


# ---------------------------------------------------------------------------
# Coordinate transforms
# ---------------------------------------------------------------------------
def center_of_mass(m1: float, r1: ArrayLike, m2: float, r2: ArrayLike) -> Vec:
    """Return the centre-of-mass position ``R = (m1 r1 + m2 r2) / M``."""
    r1 = np.asarray(r1, dtype=float)
    r2 = np.asarray(r2, dtype=float)
    return (m1 * r1 + m2 * r2) / (m1 + m2)


def center_of_mass_velocity(m1: float, v1: ArrayLike, m2: float, v2: ArrayLike) -> Vec:
    """Return the centre-of-mass velocity ``V = (m1 v1 + m2 v2) / M``."""
    v1 = np.asarray(v1, dtype=float)
    v2 = np.asarray(v2, dtype=float)
    return (m1 * v1 + m2 * v2) / (m1 + m2)


def relative_position(r1: ArrayLike, r2: ArrayLike) -> Vec:
    """Return the relative position ``r = r1 - r2``."""
    return np.asarray(r1, dtype=float) - np.asarray(r2, dtype=float)


def relative_velocity(v1: ArrayLike, v2: ArrayLike) -> Vec:
    """Return the relative velocity ``v = v1 - v2``."""
    return np.asarray(v1, dtype=float) - np.asarray(v2, dtype=float)


def reconstruct_positions(R: ArrayLike, r: ArrayLike, m1: float, m2: float) -> tuple[Vec, Vec]:
    """Invert the centre-of-mass transform.

    ``r1 = R + (m2/M) r`` and ``r2 = R - (m1/M) r``.
    """
    R = np.asarray(R, dtype=float)
    r = np.asarray(r, dtype=float)
    M = m1 + m2
    return R + (m2 / M) * r, R - (m1 / M) * r


def reconstruct_velocities(V: ArrayLike, v: ArrayLike, m1: float, m2: float) -> tuple[Vec, Vec]:
    """Invert the centre-of-mass velocity transform."""
    V = np.asarray(V, dtype=float)
    v = np.asarray(v, dtype=float)
    M = m1 + m2
    return V + (m2 / M) * v, V - (m1 / M) * v


# ---------------------------------------------------------------------------
# Dynamics
# ---------------------------------------------------------------------------
def separation(r1: ArrayLike, r2: ArrayLike) -> float:
    """Return the scalar separation ``|r1 - r2|`` in metres."""
    return float(np.linalg.norm(np.asarray(r1, dtype=float) - np.asarray(r2, dtype=float)))


def gravitational_force_magnitude(m1: float, m2: float, r: float, G: float = G_SI) -> float:
    """Return ``F = G m1 m2 / r^2`` in newtons."""
    if r <= 0.0:
        raise ValueError("Separation must be positive.")
    return G * m1 * m2 / (r * r)


def gravitational_accelerations(
    m1: float,
    m2: float,
    r1: ArrayLike,
    r2: ArrayLike,
    G: float = G_SI,
) -> tuple[Vec, Vec]:
    """Return the Newtonian accelerations ``(a1, a2)`` of both bodies.

    ``a1 = G m2 (r2 - r1) / |r2 - r1|^3`` and ``a2 = -G m1 (r2 - r1) / r^3``.
    """
    r1 = np.asarray(r1, dtype=float)
    r2 = np.asarray(r2, dtype=float)
    d = r2 - r1
    r = float(np.linalg.norm(d))
    if r <= 0.0:
        raise ValueError("Bodies occupy the same position; acceleration is undefined.")
    inv_r3 = 1.0 / (r * r * r)
    a1 = G * m2 * d * inv_r3
    a2 = -G * m1 * d * inv_r3
    return a1, a2


def relative_acceleration(m1: float, m2: float, r: ArrayLike, G: float = G_SI) -> Vec:
    """Return ``d^2 r / dt^2 = -G (m1+m2) r / |r|^3``."""
    r = np.asarray(r, dtype=float)
    norm = float(np.linalg.norm(r))
    if norm <= 0.0:
        raise ValueError("Relative separation is zero; acceleration is undefined.")
    return -G * (m1 + m2) * r / (norm ** 3)


def relative_acceleration_reduced(mu: float, m1: float, m2: float, r: ArrayLike, G: float = G_SI) -> Vec:
    """Return the acceleration of the reduced-mass particle, ``-G m1 m2 r / (mu r^3)``.

    This is algebraically identical to :func:`relative_acceleration`; the
    function exists so the engine can demonstrate the identity explicitly.
    """
    r = np.asarray(r, dtype=float)
    norm = float(np.linalg.norm(r))
    if norm <= 0.0:
        raise ValueError("Relative separation is zero; acceleration is undefined.")
    return -G * m1 * m2 * r / (mu * norm ** 3)


# ---------------------------------------------------------------------------
# Invariants
# ---------------------------------------------------------------------------
def mechanical_energy(
    m1: float,
    m2: float,
    r1: ArrayLike,
    v1: ArrayLike,
    r2: ArrayLike,
    v2: ArrayLike,
    G: float = G_SI,
) -> float:
    """Return the total mechanical energy of the isolated system in joules."""
    v1 = np.asarray(v1, dtype=float)
    v2 = np.asarray(v2, dtype=float)
    r = separation(r1, r2)
    kinetic = 0.5 * m1 * float(v1 @ v1) + 0.5 * m2 * float(v2 @ v2)
    potential = -G * m1 * m2 / r
    return kinetic + potential


def relative_energy(mu: float, m1: float, m2: float, r: ArrayLike, v: ArrayLike, G: float = G_SI) -> float:
    """Return the energy of the equivalent one-body problem in joules."""
    v = np.asarray(v, dtype=float)
    r_vec = np.asarray(r, dtype=float)
    norm = float(np.linalg.norm(r_vec))
    return 0.5 * mu * float(v @ v) - G * m1 * m2 / norm


def specific_energy(m1: float, m2: float, r: ArrayLike, v: ArrayLike, G: float = G_SI) -> float:
    """Return ``epsilon = v^2/2 - G(m1+m2)/r`` in J/kg."""
    v = np.asarray(v, dtype=float)
    norm = float(np.linalg.norm(np.asarray(r, dtype=float)))
    return 0.5 * float(v @ v) - G * (m1 + m2) / norm


def angular_momentum(
    m1: float,
    r1: ArrayLike,
    v1: ArrayLike,
    m2: float,
    r2: ArrayLike,
    v2: ArrayLike,
) -> float:
    """Return the total angular momentum about the origin, ``L = m1 r1xv1 + m2 r2xv2``."""
    r1 = np.asarray(r1, dtype=float)
    v1 = np.asarray(v1, dtype=float)
    r2 = np.asarray(r2, dtype=float)
    v2 = np.asarray(v2, dtype=float)
    return m1 * float(r1[0] * v1[1] - r1[1] * v1[0]) + m2 * float(r2[0] * v2[1] - r2[1] * v2[0])


def relative_angular_momentum(mu: float, r: ArrayLike, v: ArrayLike) -> float:
    """Return ``L_z = mu (x v_y - y v_x)`` for the relative motion."""
    r = np.asarray(r, dtype=float)
    v = np.asarray(v, dtype=float)
    return mu * float(r[0] * v[1] - r[1] * v[0])


def specific_angular_momentum(r: ArrayLike, v: ArrayLike) -> float:
    """Return ``h = x v_y - y v_x`` in m^2/s."""
    r = np.asarray(r, dtype=float)
    v = np.asarray(v, dtype=float)
    return float(r[0] * v[1] - r[1] * v[0])


def virial_ratio(m1: float, m2: float, r1: ArrayLike, v1: ArrayLike, r2: ArrayLike, v2: ArrayLike, G: float = G_SI) -> float:
    """Return ``2T/|U|``; a bound circular system returns ``1``."""
    v1 = np.asarray(v1, dtype=float)
    v2 = np.asarray(v2, dtype=float)
    kinetic = 0.5 * m1 * float(v1 @ v1) + 0.5 * m2 * float(v2 @ v2)
    potential = abs(-G * m1 * m2 / separation(r1, r2))
    return 2.0 * kinetic / potential
