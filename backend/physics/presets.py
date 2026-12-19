"""Ready-to-run physical configurations used by the interface and the report."""

from __future__ import annotations

from dataclasses import dataclass, field

from .constants import AU, DAY, G_SI, M_EARTH, M_SUN, YEAR
from .orbital import circular_velocity


@dataclass(frozen=True)
class Preset:
    """A complete, physically consistent initial-value problem."""

    id: str
    name: str
    description: str
    m1: float
    m2: float
    r1: tuple[float, float]
    r2: tuple[float, float]
    v1: tuple[float, float]
    v2: tuple[float, float]
    total_time: float
    dt: float
    solver: str = "rk4"
    G: float = G_SI
    tags: tuple[str, ...] = field(default_factory=tuple)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "m1": self.m1,
            "m2": self.m2,
            "r1": list(self.r1),
            "r2": list(self.r2),
            "v1": list(self.v1),
            "v2": list(self.v2),
            "totalTime": self.total_time,
            "dt": self.dt,
            "solver": self.solver,
            "G": self.G,
            "tags": list(self.tags),
        }


def _circular_pair(m1: float, m2: float, radius: float, G: float = G_SI) -> tuple[tuple[float, float], tuple[float, float]]:
    """Return velocities that put the pair on a circular orbit about the COM."""
    M = m1 + m2
    v_rel = circular_velocity(m1, m2, radius, G)
    # Body 1 moves counter-clockwise, body 2 follows the same centre of mass.
    v1 = (0.0, v_rel * m2 / M)
    v2 = (0.0, -v_rel * m1 / M)
    return v1, v2


def _solar_planet(m2: float, radius_au: float, speed_factor: float = 1.0) -> Preset:
    radius = radius_au * AU
    v1, v2 = _circular_pair(M_SUN, m2, radius)
    # Scale both velocities so the centre of mass stays at rest.
    v1 = (v1[0] * speed_factor, v1[1] * speed_factor)
    v2 = (v2[0] * speed_factor, v2[1] * speed_factor)
    period = 2.0 * 3.141592653589793 * (radius ** 1.5) / ((G_SI * (M_SUN + m2)) ** 0.5)
    return Preset(
        id="",
        name="",
        description="",
        m1=M_SUN,
        m2=m2,
        r1=(-radius * m2 / (M_SUN + m2), 0.0),
        r2=(radius * M_SUN / (M_SUN + m2), 0.0),
        v1=v1,
        v2=v2,
        total_time=period,
        dt=period / 1200.0,
    )


def _solar_variant(
    preset_id: str,
    name: str,
    description: str,
    speed_factor: float,
    time_factor: float,
    tags: tuple[str, ...],
) -> Preset:
    """Rebuild a solar-planet preset with a different launch speed and duration."""
    base = _solar_planet(M_EARTH, 1.0, speed_factor=speed_factor)
    return Preset(
        id=preset_id,
        name=name,
        description=description,
        m1=base.m1,
        m2=base.m2,
        r1=base.r1,
        r2=base.r2,
        v1=base.v1,
        v2=base.v2,
        total_time=base.total_time * time_factor,
        dt=base.dt,
        tags=tags,
    )


def _make_circular() -> Preset:
    return _solar_variant(
        "circular",
        "Circular Orbit",
        (
            "Earth-mass planet on a circular orbit at 1 AU around a solar-mass star. "
            "The relative speed equals the local circular speed, so the separation is constant."
        ),
        1.0,
        1.0,
        ("orbit", "circular", "baseline"),
    )


def _make_elliptical() -> Preset:
    return _solar_variant(
        "elliptical",
        "Elliptical Orbit",
        (
            "Same 1 AU system launched at 82 % of the circular speed. "
            "The relative speed is below the escape speed, so the orbit is bound and eccentric."
        ),
        0.82,
        1.0,
        ("orbit", "elliptical", "baseline"),
    )


def _make_parabolic() -> Preset:
    return _solar_variant(
        "parabolic",
        "Parabolic Trajectory",
        (
            "The relative speed is exactly the escape speed, so the specific orbital "
            "energy is zero and the trajectory is parabolic."
        ),
        2.0 ** 0.5,
        2.0,
        ("orbit", "parabolic", "critical"),
    )


def _make_hyperbolic() -> Preset:
    return _solar_variant(
        "hyperbolic",
        "Hyperbolic Trajectory",
        (
            "The relative speed exceeds the escape speed, giving positive specific "
            "energy and a hyperbolic fly-by."
        ),
        1.5,
        0.6,
        ("orbit", "hyperbolic", "flyby"),
    )


def _make_equal_mass() -> Preset:
    m = 1.0e30
    radius = 2.0 * AU
    v1, v2 = _circular_pair(m, m, radius)
    period = 2.0 * 3.141592653589793 * (radius ** 1.5) / ((G_SI * 2.0 * m) ** 0.5)
    return Preset(
        id="equal-mass",
        name="Equal Mass System",
        description=(
            "Two one-solar-mass stars separated by 2 AU. Both bodies orbit the "
            "barycentre with equal speed, and the reduced mass equals half the total mass."
        ),
        m1=m,
        m2=m,
        r1=(-radius / 2.0, 0.0),
        r2=(radius / 2.0, 0.0),
        v1=v1,
        v2=v2,
        total_time=period,
        dt=period / 1200.0,
        tags=("mass-ratio", "binary"),
    )


def _make_unequal_mass() -> Preset:
    m1 = 4.0e30
    m2 = 2.0e29
    radius = 3.0 * AU
    v1, v2 = _circular_pair(m1, m2, radius)
    period = 2.0 * 3.141592653589793 * (radius ** 1.5) / ((G_SI * (m1 + m2)) ** 0.5)
    return Preset(
        id="unequal-mass",
        name="Unequal Mass System",
        description=(
            "A four-solar-mass primary and a 0.1-solar-mass companion separated by 3 AU. "
            "The reduced mass is close to, but below, the secondary mass."
        ),
        m1=m1,
        m2=m2,
        r1=(-radius * m2 / (m1 + m2), 0.0),
        r2=(radius * m1 / (m1 + m2), 0.0),
        v1=v1,
        v2=v2,
        total_time=period,
        dt=period / 1200.0,
        tags=("mass-ratio", "binary"),
    )


def _make_extreme_ratio() -> Preset:
    m1 = M_SUN
    m2 = M_EARTH / 300.0
    radius = 0.05 * AU
    v1, v2 = _circular_pair(m1, m2, radius)
    period = 2.0 * 3.141592653589793 * (radius ** 1.5) / ((G_SI * (m1 + m2)) ** 0.5)
    return Preset(
        id="extreme-ratio",
        name="Extreme Mass Ratio",
        description=(
            "A solar-mass star with a Moon-mass companion at 0.05 AU. "
            "The reduced mass is within one part in 10^5 of the secondary mass."
        ),
        m1=m1,
        m2=m2,
        r1=(-radius * m2 / (m1 + m2), 0.0),
        r2=(radius * m1 / (m1 + m2), 0.0),
        v1=v1,
        v2=v2,
        total_time=period * 2.0,
        dt=period / 2000.0,
        tags=("mass-ratio", "extreme"),
    )


def _make_earth_moon() -> Preset:
    """Earth-Moon-like pair in SI, used as the textbook example."""
    m1 = M_EARTH
    m2 = 7.342e22
    radius = 3.844e8
    v1, v2 = _circular_pair(m1, m2, radius)
    period = 2.0 * 3.141592653589793 * (radius ** 1.5) / ((G_SI * (m1 + m2)) ** 0.5)
    return Preset(
        id="earth-moon",
        name="Earth–Moon System",
        description=(
            "The real Earth–Moon pair at its mean separation of 384 400 km. "
            "This is the reference case used in the report."
        ),
        m1=m1,
        m2=m2,
        r1=(-radius * m2 / (m1 + m2), 0.0),
        r2=(radius * m1 / (m1 + m2), 0.0),
        v1=v1,
        v2=v2,
        total_time=period,
        dt=period / 1200.0,
        tags=("real-system", "baseline"),
    )


PRESETS: dict[str, Preset] = {
    p.id: p
    for p in (
        _make_circular(),
        _make_elliptical(),
        _make_parabolic(),
        _make_hyperbolic(),
        _make_equal_mass(),
        _make_unequal_mass(),
        _make_extreme_ratio(),
        _make_earth_moon(),
    )
}


def get_preset(preset_id: str) -> Preset:
    """Return a preset by identifier, raising ``KeyError`` when unknown."""
    try:
        return PRESETS[preset_id]
    except KeyError as exc:  # pragma: no cover - defensive branch
        raise KeyError(f"Unknown preset: {preset_id}") from exc


def list_presets() -> list[dict]:
    """Return the public description of every preset."""
    return [p.to_dict() for p in PRESETS.values()]


# A convenient SI reference case for tests and the report.
EARTH_MOON = PRESETS["earth-moon"]
DAY_SECONDS = DAY
YEAR_SECONDS = YEAR
