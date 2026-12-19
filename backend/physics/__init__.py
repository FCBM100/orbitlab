"""ORBITLAB physics package.

The package is deliberately free of any web-framework import so it can be used
from scripts, tests and notebooks as well as from the API layer.
"""

from __future__ import annotations

from .constants import AU, DAY, G_SI, M_EARTH, M_MOON, M_SUN, YEAR
from .orbital import (
    OrbitalElements,
    circular_velocity,
    classify_orbit,
    escape_velocity,
    orbital_elements,
    orbital_period,
    orbit_points,
)
from .presets import PRESETS, Preset, get_preset, list_presets
from .twobody import (
    angular_momentum,
    center_of_mass,
    center_of_mass_velocity,
    gravitational_accelerations,
    gravitational_force_magnitude,
    mechanical_energy,
    reconstruct_positions,
    reconstruct_velocities,
    reduced_mass,
    reduced_mass_ratio,
    relative_acceleration,
    relative_acceleration_reduced,
    relative_angular_momentum,
    relative_energy,
    relative_position,
    relative_velocity,
    separation,
    specific_angular_momentum,
    specific_energy,
    total_mass,
)

__all__ = [
    "AU",
    "DAY",
    "G_SI",
    "M_EARTH",
    "M_MOON",
    "M_SUN",
    "YEAR",
    "PRESETS",
    "OrbitalElements",
    "Preset",
    "angular_momentum",
    "center_of_mass",
    "center_of_mass_velocity",
    "circular_velocity",
    "classify_orbit",
    "escape_velocity",
    "get_preset",
    "gravitational_accelerations",
    "gravitational_force_magnitude",
    "list_presets",
    "mechanical_energy",
    "orbital_elements",
    "orbital_period",
    "orbit_points",
    "reconstruct_positions",
    "reconstruct_velocities",
    "reduced_mass",
    "reduced_mass_ratio",
    "relative_acceleration",
    "relative_acceleration_reduced",
    "relative_angular_momentum",
    "relative_energy",
    "relative_position",
    "relative_velocity",
    "separation",
    "specific_angular_momentum",
    "specific_energy",
    "total_mass",
]
