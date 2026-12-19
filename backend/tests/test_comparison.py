"""Model-comparison tests: two-body relative motion vs reduced-mass motion."""

from __future__ import annotations

from dataclasses import replace

import numpy as np
import pytest

from physics.presets import PRESETS
from solvers.simulation import SimulationConfig, compare_models, simulate_reduced_mass, simulate_two_body


@pytest.mark.parametrize(
    "preset_id",
    ["circular", "elliptical", "hyperbolic", "equal-mass", "unequal-mass", "extreme-ratio", "earth-moon"],
)
def test_models_agree_on_relative_motion(preset_id: str) -> None:
    config = SimulationConfig.from_preset(PRESETS[preset_id], sample_limit=300)
    comparison = compare_models(config)
    scale = float(np.max(np.linalg.norm(comparison.two_body.relative, axis=1)))
    assert comparison.statistics["maxPositionDifference"] < 1e-8 * scale
    speed_scale = float(np.max(np.linalg.norm(comparison.two_body.relative_velocity_series, axis=1)))
    assert comparison.statistics["maxVelocityDifference"] < 1e-7 * speed_scale


@pytest.mark.parametrize("solver", ["rk4", "verlet", "dop853"])
def test_agreement_is_solver_independent(solver: str) -> None:
    config = replace(SimulationConfig.from_preset(PRESETS["earth-moon"]), solver=solver)
    comparison = compare_models(config)
    scale = np.max(comparison.two_body.separation)
    assert comparison.statistics["maxPositionDifference"] < 1e-7 * scale


def test_same_initial_conditions_are_used() -> None:
    config = SimulationConfig.from_preset(PRESETS["elliptical"])
    body = simulate_two_body(config)
    reduced = simulate_reduced_mass(config)
    expected_r = body.r1[0] - body.r2[0]
    expected_v = body.v1[0] - body.v2[0]
    assert np.allclose(reduced.r[0], expected_r, rtol=1e-12)
    assert np.allclose(reduced.v[0], expected_v, rtol=1e-12)
    assert config.m1 == body.config.m1 == reduced.config.m1
    assert config.m2 == body.config.m2 == reduced.config.m2
    assert config.solver == body.config.solver == reduced.config.solver
    assert config.dt == body.config.dt == reduced.config.dt


def test_origin_of_difference_is_numerical_not_physical() -> None:
    """With tighter tolerances the two models converge to the same trajectory."""
    config = replace(SimulationConfig.from_preset(PRESETS["elliptical"]), solver="dop853", rtol=1e-12, atol=1e-14)
    loose = compare_models(replace(config, rtol=1e-6, atol=1e-8))
    tight = compare_models(config)
    assert tight.statistics["maxPositionDifference"] <= loose.statistics["maxPositionDifference"] + 1e-12


def test_comparison_reports_all_required_statistics() -> None:
    config = SimulationConfig.from_preset(PRESETS["circular"], sample_limit=100)
    payload = compare_models(config).to_dict()
    for key in (
        "maxPositionDifference",
        "meanPositionDifference",
        "maxVelocityDifference",
        "finalPositionDifference",
    ):
        assert key in payload["statistics"]
        assert payload["statistics"][key] >= 0.0
    assert len(payload["series"]["time"]) == len(payload["series"]["positionDifference"])
    assert "twoBody" in payload and "reducedMassModel" in payload


def test_dop853_comparison_keeps_common_grid() -> None:
    config = replace(SimulationConfig.from_preset(PRESETS["circular"]), solver="dop853")
    comparison = compare_models(config)
    assert comparison.time[0] == 0.0
    assert comparison.time[-1] == pytest.approx(config.total_time, rel=1e-9)
    assert np.all(np.diff(comparison.time) > 0.0)
