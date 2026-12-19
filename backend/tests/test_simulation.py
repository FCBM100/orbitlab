"""Simulation tests: conservation, known orbits, collisions and convergence."""

from __future__ import annotations

from dataclasses import replace

import numpy as np
import pytest

from physics.constants import AU, G_SI, M_EARTH, M_SUN
from physics.orbital import circular_velocity, orbital_period
from physics.presets import PRESETS
from solvers.integrators import SolverError, convergence_order
from solvers.simulation import (
    SimulationConfig,
    SimulationError,
    simulate_reduced_mass,
    simulate_two_body,
)


class TestConfiguration:
    def test_rejects_non_positive_mass(self) -> None:
        with pytest.raises(SimulationError):
            SimulationConfig(m1=0.0, m2=1.0, total_time=10.0, dt=0.1)

    def test_rejects_step_larger_than_time(self) -> None:
        with pytest.raises(SimulationError):
            SimulationConfig(m1=1.0, m2=1.0, total_time=10.0, dt=20.0)

    def test_rejects_too_few_steps(self) -> None:
        with pytest.raises(SimulationError):
            SimulationConfig(m1=1.0, m2=1.0, total_time=10.0, dt=9.0)

    def test_rejects_coincident_bodies(self) -> None:
        with pytest.raises(SimulationError):
            SimulationConfig(m1=1.0, m2=1.0, r1=(0.0, 0.0), r2=(0.0, 0.0), total_time=10.0, dt=0.1)

    def test_unsupported_solver_raises(self) -> None:
        config = SimulationConfig(m1=1.0, m2=1.0, total_time=10.0, dt=0.1, solver="magic")
        with pytest.raises(SolverError):
            simulate_two_body(config)

    def test_steps_property(self) -> None:
        config = SimulationConfig(m1=1.0, m2=1.0, total_time=10.0, dt=0.01)
        assert config.steps == 1000
        assert len(config.time_grid()) == 1001
        assert config.time_grid()[-1] == pytest.approx(10.0)


class TestCircularOrbit:
    @pytest.mark.parametrize("solver", ["rk4", "verlet", "dop853"])
    def test_separation_is_constant(self, solver: str) -> None:
        config = replace(SimulationConfig.from_preset(PRESETS["earth-moon"]), solver=solver)
        result = simulate_two_body(config)
        separation = result.separation
        relative_variation = np.max(np.abs(separation - separation[0])) / separation[0]
        assert relative_variation < 1e-4

    def test_energy_conserved_rk4(self, earth_moon_config) -> None:
        result = simulate_two_body(earth_moon_config)
        assert result.energy_drift() is not None
        assert result.energy_drift() < 1e-8

    def test_angular_momentum_conserved(self, earth_moon_config) -> None:
        result = simulate_two_body(earth_moon_config)
        assert result.angular_momentum_drift() is not None
        assert result.angular_momentum_drift() < 1e-8

    def test_center_of_mass_stays_at_rest(self, earth_moon_config) -> None:
        result = simulate_two_body(earth_moon_config)
        com = result.com
        drift = np.max(np.linalg.norm(com - com[0], axis=1))
        assert drift < 1e-6 * np.max(result.separation)
        assert np.max(np.linalg.norm(result.com_velocity, axis=1)) < 1e-9

    def test_orbit_closes_after_one_period(self) -> None:
        config = SimulationConfig.from_preset(PRESETS["circular"])
        result = simulate_two_body(config)
        closure = np.linalg.norm(result.relative[0] - result.relative[-1])
        assert closure / np.linalg.norm(result.relative[0]) < 1e-5


class TestMassRatios:
    def test_equal_mass_bodies_share_the_orbit(self) -> None:
        config = SimulationConfig.from_preset(PRESETS["equal-mass"])
        result = simulate_two_body(config)
        r1 = np.linalg.norm(result.r1, axis=1)
        r2 = np.linalg.norm(result.r2, axis=1)
        assert np.allclose(r1, r2, rtol=1e-6)
        assert np.max(np.abs(result.com)) < 1e-6 * np.max(r1)

    def test_unequal_mass_barycentre_is_near_the_primary(self) -> None:
        config = SimulationConfig.from_preset(PRESETS["unequal-mass"])
        result = simulate_two_body(config)
        amplitude1 = np.max(np.linalg.norm(result.r1, axis=1))
        amplitude2 = np.max(np.linalg.norm(result.r2, axis=1))
        # The COM-referenced radii scale as m2/m1 = 0.05.
        assert amplitude1 < amplitude2
        assert amplitude1 / amplitude2 == pytest.approx(config.m2 / config.m1, rel=1e-3)

    def test_reduced_mass_model_reconstructs_both_bodies(self) -> None:
        config = SimulationConfig.from_preset(PRESETS["unequal-mass"])
        body = simulate_two_body(config)
        reduced = simulate_reduced_mass(config)
        m1, m2 = config.m1, config.m2
        M = m1 + m2
        R = body.com
        r1 = R + (m2 / M) * reduced.r
        r2 = R - (m1 / M) * reduced.r
        assert np.allclose(r1, body.r1, rtol=1e-9, atol=1e-3 * np.max(body.separation))
        assert np.allclose(r2, body.r2, rtol=1e-9, atol=1e-3 * np.max(body.separation))


class TestLongTimeAndConvergence:
    def test_long_run_energy_bounded(self) -> None:
        base = SimulationConfig.from_preset(PRESETS["earth-moon"])
        config = replace(base, total_time=base.total_time * 5, sample_limit=200)
        result = simulate_two_body(config)
        assert result.energy_drift() < 1e-7

    def test_rk4_fourth_order_convergence(self) -> None:
        base = SimulationConfig.from_preset(PRESETS["circular"])
        reference = simulate_two_body(
            replace(base, solver="dop853", dt=base.total_time / 4000, rtol=1e-12, atol=1e-14)
        )
        errors, steps = [], []
        for n in (250, 500, 1000, 2000):
            result = simulate_two_body(replace(base, dt=base.total_time / n))
            # Both trajectories end exactly at the total time, so the final-state
            # error needs no interpolation and isolates the integrator error.
            errors.append(float(np.linalg.norm(result.r1[-1] - reference.r1[-1])))
            steps.append(base.total_time / n)
        order = convergence_order(errors, steps)
        assert 3.5 < order < 4.5

    def test_euler_is_less_accurate_than_rk4(self) -> None:
        base = SimulationConfig.from_preset(PRESETS["circular"])
        dt = base.total_time / 400
        euler = simulate_two_body(replace(base, solver="euler", dt=dt))
        rk4 = simulate_two_body(replace(base, solver="rk4", dt=dt))
        assert euler.energy_drift() > 100.0 * rk4.energy_drift()

    def test_dop853_matches_grid(self) -> None:
        config = SimulationConfig.from_preset(PRESETS["circular"], solver="dop853")
        result = simulate_two_body(config)
        assert len(result.time) == config.steps + 1
        assert result.energy_drift() < 1e-9


class TestCollisionDetection:
    def test_radial_infall_triggers_termination(self) -> None:
        # Two bodies released from rest fall into each other.
        config = SimulationConfig(
            m1=1.0e24,
            m2=1.0e24,
            r1=(-1.0e7, 0.0),
            r2=(1.0e7, 0.0),
            v1=(0.0, 0.0),
            v2=(0.0, 0.0),
            total_time=1.0e5,
            dt=10.0,
            solver="rk4",
            collision_radius=2.0e6,
        )
        result = simulate_two_body(config)
        assert result.terminated is True
        assert result.separation[-1] <= 2.0e6 * (1.0 + 1e-9)
        assert len(result.time) < config.steps + 1

    def test_no_false_positive_on_circular_orbit(self) -> None:
        config = SimulationConfig.from_preset(PRESETS["earth-moon"], collision_radius=1.0e7)
        result = simulate_two_body(config)
        assert result.terminated is False
        assert len(result.time) == config.steps + 1


class TestReducedModel:
    def test_relative_motion_obeys_one_body_equation(self) -> None:
        config = SimulationConfig.from_preset(PRESETS["circular"])
        reduced = simulate_reduced_mass(config)
        speed = np.linalg.norm(reduced.v, axis=1)
        assert np.max(np.abs(speed - speed[0])) / speed[0] < 1e-6
        assert np.max(np.abs(reduced.separation - reduced.separation[0])) / reduced.separation[0] < 1e-6

    def test_relative_energy_equals_total_energy(self, circular_config) -> None:
        body = simulate_two_body(circular_config)
        reduced = simulate_reduced_mass(circular_config)
        assert np.allclose(body.energy, reduced.energy, rtol=1e-9)
        assert np.allclose(body.angular_momentum, reduced.angular_momentum, rtol=1e-9)
