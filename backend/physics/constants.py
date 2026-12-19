"""Physical constants and unit conversions used across ORBITLAB.

All internal computations are performed in SI units (metre, kilogram, second).
"""

from __future__ import annotations

#: CODATA 2018 gravitational constant, m^3 kg^-1 s^-2
G_SI: float = 6.67430e-11

#: Astronomical unit, m
AU: float = 1.495978707e11

#: Mean solar day, s
DAY: float = 86400.0

#: Julian year, s
YEAR: float = 365.25 * DAY

#: Nominal solar mass, kg
M_SUN: float = 1.98847e30

#: Nominal Earth mass, kg
M_EARTH: float = 5.9722e24

#: Nominal lunar mass, kg
M_MOON: float = 7.342e22

#: Mass unit factors to kilograms.
MASS_UNITS: dict[str, float] = {
    "kg": 1.0,
    "g": 1.0e-3,
    "earth": M_EARTH,
    "solar": M_SUN,
}

#: Length unit factors to metres.
LENGTH_UNITS: dict[str, float] = {
    "m": 1.0,
    "km": 1.0e3,
    "au": AU,
}

#: Time unit factors to seconds.
TIME_UNITS: dict[str, float] = {
    "s": 1.0,
    "min": 60.0,
    "h": 3600.0,
    "day": DAY,
    "year": YEAR,
}
