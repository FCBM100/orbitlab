"""Orbital mechanics: classification of the relative orbit and its elements.

All relations are expressed for the equivalent one-body problem whose
gravitational parameter is ``mu_G = G (m1 + m2)``.
"""

from __future__ import annotations

import math
from dataclasses import asdict, dataclass

import numpy as np
from numpy.typing import ArrayLike

from .constants import G_SI
from .twobody import separation, specific_angular_momentum, specific_energy


@dataclass(frozen=True)
class OrbitalElements:
    """Geometric elements of the relative orbit (SI units unless stated)."""

    classification: str
    specific_energy: float  # J/kg
    specific_angular_momentum: float  # m^2/s
    semi_major_axis: float | None  # m, None for parabolic / hyperbolic
    eccentricity: float | None  # dimensionless
    periapsis: float | None  # m
    apoapsis: float | None  # m
    period: float | None  # s
    impact_parameter: float | None  # m, for unbound orbits

    def to_dict(self) -> dict:
        return asdict(self)


def circular_velocity(m1: float, m2: float, r: float, G: float = G_SI) -> float:
    """Return the circular orbital speed ``sqrt(G(m1+m2)/r)``."""
    return math.sqrt(G * (m1 + m2) / r)


def escape_velocity(m1: float, m2: float, r: float, G: float = G_SI) -> float:
    """Return the escape speed ``sqrt(2G(m1+m2)/r)``."""
    return math.sqrt(2.0 * G * (m1 + m2) / r)


def classify_orbit(specific_energy_value: float, eccentricity: float, tol: float = 1e-9) -> str:
    """Classify a Keplerian orbit from its specific energy and eccentricity.

    ``specific_energy_value`` is compared with ``tol`` as a dimensionless ratio
    against a positive energy scale (the engine passes ``epsilon r / (G M)``).
    ``epsilon < 0`` gives a bound orbit (circular or elliptical), ``epsilon = 0``
    a parabolic trajectory and ``epsilon > 0`` a hyperbolic trajectory.  The
    eccentricity disambiguates the circular case.
    """
    if abs(specific_energy_value) <= tol:
        return "parabolic"
    if specific_energy_value < 0.0:
        return "circular" if eccentricity < 1e-6 else "elliptical"
    return "hyperbolic"


def orbital_elements(
    m1: float,
    m2: float,
    r: ArrayLike,
    v: ArrayLike,
    G: float = G_SI,
) -> OrbitalElements:
    """Compute orbital elements from a relative position and velocity.

    Parameters
    ----------
    m1, m2:
        Masses of the two bodies in kg.
    r, v:
        Relative position (m) and relative velocity (m/s) vectors.
    """
    r_vec = np.asarray(r, dtype=float)
    v_vec = np.asarray(v, dtype=float)
    r_norm = float(np.linalg.norm(r_vec))
    v_norm = float(np.linalg.norm(v_vec))
    mu_G = G * (m1 + m2)

    eps = specific_energy(m1, m2, r_vec, v_vec, G)
    h = specific_angular_momentum(r_vec, v_vec)

    if abs(h) < 1e-14 * max(1.0, r_norm * v_norm):
        # Radial trajectory: angular momentum vanishes and the conic is degenerate.
        eccentricity = 1.0
    else:
        eccentricity = math.sqrt(max(0.0, 1.0 + 2.0 * eps * h * h / (mu_G * mu_G)))

    # Dimensionless energy parameter epsilon*r/(G M); zero exactly for a
    # parabolic orbit, which makes the classification scale-free.
    classification = classify_orbit(eps * r_norm / mu_G, eccentricity, tol=1e-10)

    if classification in ("circular", "elliptical"):
        a = -mu_G / (2.0 * eps)
        period = 2.0 * math.pi * math.sqrt(a ** 3 / mu_G)
        periapsis = a * (1.0 - eccentricity)
        apoapsis = a * (1.0 + eccentricity)
        impact = None
    elif classification == "parabolic":
        # The semi-major axis and the period are infinite for a parabola; the
        # periapsis and the impact parameter remain finite.
        a = None
        period = None
        periapsis = h * h / (2.0 * mu_G)
        apoapsis = None
        impact = None
    else:
        a = -mu_G / (2.0 * eps)
        period = None
        periapsis = h * h / (mu_G * (1.0 + eccentricity)) if eccentricity > 0 else None
        apoapsis = None
        impact = abs(h) / v_norm if v_norm > 0 else None

    return OrbitalElements(
        classification=classification,
        specific_energy=eps,
        specific_angular_momentum=h,
        semi_major_axis=a,
        eccentricity=eccentricity,
        periapsis=periapsis,
        apoapsis=apoapsis,
        period=period,
        impact_parameter=impact,
    )


def orbit_points(
    m1: float,
    m2: float,
    r: ArrayLike,
    v: ArrayLike,
    samples: int = 512,
    G: float = G_SI,
) -> tuple[np.ndarray, np.ndarray]:
    """Return a parametric sampling of the conic defined by ``(r, v)``.

    Used by the interface to draw the osculating orbit, not to propagate the
    motion.  Bound orbits sample one full period; unbound orbits sample a
    fixed true-anomaly window.
    """
    elements = orbital_elements(m1, m2, r, v, G)
    r_vec = np.asarray(r, dtype=float)
    v_vec = np.asarray(v, dtype=float)
    h = elements.specific_angular_momentum
    if abs(h) < 1e-14:
        return np.array([r_vec[0]]), np.array([r_vec[1]])

    e = elements.eccentricity or 0.0
    p = h * h / (G * (m1 + m2))
    if e < 1.0:
        theta = np.linspace(0.0, 2.0 * np.pi, samples)
    else:
        limit = math.acos(min(0.999, 1.0 / max(e, 1.0 + 1e-6))) if e > 1.0 else 1.0
        limit = min(limit, 1.2)
        theta = np.linspace(-limit, limit, samples)

    radius = p / (1.0 + e * np.cos(theta))
    rotation = math.atan2(r_vec[1], r_vec[0])
    x = radius * np.cos(theta + rotation)
    y = radius * np.sin(theta + rotation)
    return x, y


def relative_separation_series(r1: np.ndarray, r2: np.ndarray) -> np.ndarray:
    """Return the separation time series for two position arrays."""
    return np.linalg.norm(r1 - r2, axis=1)


def orbital_period(m1: float, m2: float, semi_major_axis: float, G: float = G_SI) -> float:
    """Return Kepler's third-law period in seconds."""
    return 2.0 * math.pi * math.sqrt(semi_major_axis ** 3 / (G * (m1 + m2)))


def separation_at_periapsis(m1: float, m2: float, r: ArrayLike, v: ArrayLike, G: float = G_SI) -> float:
    """Return the periapsis distance of the osculating orbit."""
    elements = orbital_elements(m1, m2, r, v, G)
    return elements.periapsis or separation(r, np.zeros(2))
