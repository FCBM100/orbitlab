"""Physics-engine tests: closed-form relations and invariants."""

from __future__ import annotations

import math

import numpy as np
import pytest

from experiments.experiments import reduced_mass_vs_ratio
from physics.constants import AU, G_SI, M_EARTH, M_MOON, M_SUN
from physics.orbital import (
    circular_velocity,
    classify_orbit,
    escape_velocity,
    orbital_elements,
    orbital_period,
)
from physics.twobody import (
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
)


class TestReducedMass:
    def test_known_exact_values(self) -> None:
        assert reduced_mass(2.0, 2.0) == pytest.approx(1.0)
        assert reduced_mass(3.0, 6.0) == pytest.approx(2.0)

    def test_equal_masses_give_maximum_ratio(self) -> None:
        # mu = m/2 and M = 2m, so mu/M = 1/4 is the maximum of r/(1+r)^2.
        assert reduced_mass_ratio(7.0, 7.0) == pytest.approx(0.25)

    def test_smaller_than_lightest_body(self) -> None:
        for m1, m2 in [(1.0, 2.0), (M_EARTH, M_MOON), (M_SUN, M_EARTH), (1e-3, 1e25)]:
            mu = reduced_mass(m1, m2)
            assert mu <= min(m1, m2) * (1.0 + 1e-12)
            assert mu == pytest.approx(m1 * m2 / (m1 + m2), rel=1e-15)

    def test_harmonic_reciprocal_identity(self) -> None:
        m1, m2 = 5.0, 11.0
        assert 1.0 / reduced_mass(m1, m2) == pytest.approx(1.0 / m1 + 1.0 / m2)

    def test_symmetry(self) -> None:
        assert reduced_mass(3.0, 5.0) == pytest.approx(reduced_mass(5.0, 3.0))

    def test_earth_moon_reference(self) -> None:
        assert reduced_mass(M_EARTH, 7.342e22) == pytest.approx(7.252836334404081e22, rel=1e-12)

    def test_rejects_non_positive(self) -> None:
        with pytest.raises(ValueError):
            reduced_mass(0.0, 1.0)
        with pytest.raises(ValueError):
            reduced_mass(1.0, -2.0)


class TestGravitation:
    def test_inverse_square_law(self) -> None:
        f1 = gravitational_force_magnitude(M_EARTH, M_MOON, 1.0e8)
        f2 = gravitational_force_magnitude(M_EARTH, M_MOON, 2.0e8)
        assert f1 / f2 == pytest.approx(4.0, rel=1e-12)

    def test_force_value(self) -> None:
        expected = G_SI * M_EARTH * M_MOON / (3.844e8) ** 2
        assert gravitational_force_magnitude(M_EARTH, M_MOON, 3.844e8) == pytest.approx(expected, rel=1e-15)

    def test_newtons_third_law(self) -> None:
        r1 = np.array([0.0, 0.0])
        r2 = np.array([4.0e8, 3.0e8])
        a1, a2 = gravitational_accelerations(M_EARTH, M_MOON, r1, r2)
        # m1 a1 + m2 a2 = 0
        assert np.allclose(M_EARTH * a1 + M_MOON * a2, 0.0, atol=1e-12 * abs(M_EARTH * a1[0]))

    def test_acceleration_magnitude(self) -> None:
        r1, r2 = np.array([0.0, 0.0]), np.array([2.0e8, 0.0])
        a1, _ = gravitational_accelerations(M_EARTH, M_MOON, r1, r2)
        expected = G_SI * M_MOON / (2.0e8) ** 2
        assert a1[0] == pytest.approx(expected, rel=1e-14)
        assert a1[1] == 0.0

    def test_reduced_acceleration_identity(self) -> None:
        r = np.array([1.0e9, -2.0e9])
        mu = reduced_mass(M_EARTH, M_MOON)
        a_direct = relative_acceleration(M_EARTH, M_MOON, r)
        a_reduced = relative_acceleration_reduced(mu, M_EARTH, M_MOON, r)
        assert np.allclose(a_direct, a_reduced, rtol=1e-14)

    def test_zero_separation_raises(self) -> None:
        with pytest.raises(ValueError):
            gravitational_accelerations(1.0, 1.0, [0.0, 0.0], [0.0, 0.0])


class TestCoordinates:
    def test_center_of_mass_definition(self) -> None:
        r1, r2 = np.array([-1.0, 0.0]), np.array([3.0, 2.0])
        R = center_of_mass(1.0, r1, 3.0, r2)
        assert np.allclose(R, (1.0 * r1 + 3.0 * r2) / 4.0)
        assert np.allclose(R, [2.0, 1.5])

    def test_relative_coordinates(self) -> None:
        r1, r2 = np.array([2.0, 5.0]), np.array([-1.0, 1.0])
        assert np.allclose(relative_position(r1, r2), [3.0, 4.0])
        v1, v2 = np.array([1.0, 0.0]), np.array([0.0, 2.0])
        assert np.allclose(relative_velocity(v1, v2), [1.0, -2.0])

    def test_position_reconstruction_round_trip(self) -> None:
        rng = np.random.default_rng(42)
        for _ in range(20):
            m1, m2 = rng.uniform(0.1, 10.0, 2)
            r1, r2 = rng.normal(size=2), rng.normal(size=2)
            R = center_of_mass(m1, r1, m2, r2)
            r = relative_position(r1, r2)
            got1, got2 = reconstruct_positions(R, r, m1, m2)
            assert np.allclose(got1, r1, rtol=1e-13, atol=1e-13)
            assert np.allclose(got2, r2, rtol=1e-13, atol=1e-13)

    def test_velocity_reconstruction_round_trip(self) -> None:
        m1, m2 = 2.0, 5.0
        v1, v2 = np.array([1.0, 2.0]), np.array([-3.0, 0.5])
        V = center_of_mass_velocity(m1, v1, m2, v2)
        v = relative_velocity(v1, v2)
        got1, got2 = reconstruct_velocities(V, v, m1, m2)
        assert np.allclose(got1, v1)
        assert np.allclose(got2, v2)

    def test_relative_and_com_are_independent(self) -> None:
        m1, m2 = 3.0, 1.0
        r1, r2 = np.array([0.0, 0.0]), np.array([4.0, 0.0])
        R = center_of_mass(m1, r1, m2, r2)
        assert np.allclose(R, [1.0, 0.0])
        # The COM-referenced positions split the relative vector in the mass ratio.
        assert np.allclose(r1 - R, (m2 / (m1 + m2)) * (r1 - r2))
        assert np.allclose(r2 - R, -(m1 / (m1 + m2)) * (r1 - r2))
        assert separation(r1, r2) == pytest.approx(4.0)
        assert m1 + m2 == pytest.approx(4.0)


class TestInvariants:
    def test_energy_of_circular_orbit(self) -> None:
        m1, m2, r = M_SUN, M_EARTH, AU
        v = circular_velocity(m1, m2, r)
        # Place the pair symmetrically about the origin with zero COM velocity.
        r1 = np.array([-r * m2 / (m1 + m2), 0.0])
        r2 = np.array([r * m1 / (m1 + m2), 0.0])
        v1 = np.array([0.0, v * m2 / (m1 + m2)])
        v2 = np.array([0.0, -v * m1 / (m1 + m2)])
        energy = mechanical_energy(m1, m2, r1, v1, r2, v2)
        expected = -G_SI * m1 * m2 / (2.0 * r)
        assert energy == pytest.approx(expected, rel=1e-10)

    def test_relative_energy_equals_total_for_zero_com_motion(self) -> None:
        m1, m2, r = M_SUN, M_EARTH, AU
        v = circular_velocity(m1, m2, r)
        mu = reduced_mass(m1, m2)
        R = center_of_mass(m1, [-r * m2 / (m1 + m2), 0.0], m2, [r * m1 / (m1 + m2), 0.0])
        v1 = np.array([0.0, v * m2 / (m1 + m2)])
        v2 = np.array([0.0, -v * m1 / (m1 + m2)])
        r_rel = np.array([-r, 0.0])
        assert np.allclose(R, 0.0, atol=1e-6)
        total = mechanical_energy(m1, m2, [-r * m2 / (m1 + m2), 0.0], v1, [r * m1 / (m1 + m2), 0.0], v2)
        relative = relative_energy(mu, m1, m2, r_rel, np.array([0.0, v]))
        assert relative == pytest.approx(total, rel=1e-12)

    def test_angular_momentum_additivity(self) -> None:
        m1, m2 = 2.0, 3.0
        r1, r2 = np.array([1.0, 0.0]), np.array([-1.0, 2.0])
        v1, v2 = np.array([0.0, 2.0]), np.array([1.0, 0.0])
        total = angular_momentum(m1, r1, v1, m2, r2, v2)
        mu = reduced_mass(m1, m2)
        R = center_of_mass(m1, r1, m2, r2)
        V = center_of_mass_velocity(m1, v1, m2, v2)
        orbital = (m1 + m2) * (R[0] * V[1] - R[1] * V[0])
        internal = relative_angular_momentum(mu, r1 - r2, v1 - v2)
        assert total == pytest.approx(orbital + internal, rel=1e-12)

    def test_orbital_elements_circular(self) -> None:
        r = AU
        v = circular_velocity(M_SUN, M_EARTH, r)
        el = orbital_elements(M_SUN, M_EARTH, [r, 0.0], [0.0, v])
        assert el.classification == "circular"
        assert el.semi_major_axis == pytest.approx(r, rel=1e-12)
        assert el.eccentricity == pytest.approx(0.0, abs=1e-12)
        assert el.period == pytest.approx(orbital_period(M_SUN, M_EARTH, r), rel=1e-12)

    def test_orbital_elements_parabolic(self) -> None:
        r = AU
        v = escape_velocity(M_SUN, M_EARTH, r)
        el = orbital_elements(M_SUN, M_EARTH, [r, 0.0], [0.0, v])
        assert el.classification == "parabolic"
        assert el.eccentricity == pytest.approx(1.0, abs=1e-9)
        assert el.semi_major_axis is None
        assert el.periapsis == pytest.approx(r, rel=1e-9)

    def test_orbital_elements_hyperbolic(self) -> None:
        r = AU
        v = 1.5 * circular_velocity(M_SUN, M_EARTH, r)
        el = orbital_elements(M_SUN, M_EARTH, [r, 0.0], [0.0, v])
        assert el.classification == "hyperbolic"
        assert el.specific_energy > 0.0
        assert el.eccentricity is not None and el.eccentricity > 1.0
        assert el.semi_major_axis is not None and el.semi_major_axis < 0.0

    def test_classification_thresholds(self) -> None:
        assert classify_orbit(-1.0, 0.0) == "circular"
        assert classify_orbit(-1.0, 0.3) == "elliptical"
        assert classify_orbit(0.0, 1.0) == "parabolic"
        assert classify_orbit(1.0, 1.4) == "hyperbolic"


class TestExperimentSanity:
    def test_reduced_mass_experiment_bounded(self) -> None:
        payload = reduced_mass_vs_ratio()
        values = payload["series"][0]["y"]
        assert max(values) == pytest.approx(0.25, abs=1e-3)
        assert all(0.0 < value <= 0.25 + 1e-12 for value in values)
        # Symmetry: exchanging m1 and m2 maps the ratio to its reciprocal.
        assert payload["metrics"]["equalMassRatio"] == pytest.approx(0.25)
        assert len(payload["table"]["rows"]) == 33
