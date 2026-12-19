"""Experiment tests: every experiment runs and returns physically valid output."""

from __future__ import annotations

import math

import pytest

from experiments.experiments import EXPERIMENT_ORDER, ExperimentError, list_experiments, run_experiment


@pytest.mark.parametrize("experiment_id", EXPERIMENT_ORDER)
def test_experiment_payload_is_complete(experiment_id: str) -> None:
    payload = run_experiment(experiment_id)
    for key in (
        "id",
        "title",
        "objective",
        "question",
        "hypothesis",
        "independentVariable",
        "controlledVariables",
        "procedure",
        "measuredQuantities",
        "expectedBehaviour",
        "parameters",
        "table",
        "series",
        "metrics",
        "interpretation",
    ):
        assert key in payload, f"missing {key}"
    assert payload["id"] == experiment_id
    assert len(payload["series"]) >= 1
    assert len(payload["table"]["columns"]) == len(payload["table"]["rows"][0].values())
    for series in payload["series"]:
        assert len(series["x"]) == len(series["y"])
        assert all(math.isfinite(v) for v in series["y"])


def test_eight_experiments_are_registered() -> None:
    catalogue = list_experiments()
    assert len(catalogue) == 8
    assert [item["number"] for item in catalogue] == list(range(1, 9))


def test_inverse_square_exponent() -> None:
    payload = run_experiment("force-separation")
    assert payload["metrics"]["fittedExponent"] == pytest.approx(-2.0, abs=1e-9)


def test_escape_transition_at_sqrt_two() -> None:
    payload = run_experiment("velocity-orbit")
    assert payload["metrics"]["escapeRatio"] == pytest.approx(math.sqrt(2.0), rel=1e-12)
    classes = [row["classification"] for row in payload["table"]["rows"]]
    assert "hyperbolic" in classes and "circular" in classes


def test_energy_experiment_orders_solvers() -> None:
    payload = run_experiment("energy-conservation")
    errors = {row["solver"]: row["maxRelativeError"] for row in payload["table"]["rows"]}
    assert errors["euler"] > errors["rk4"]
    assert errors["euler"] > errors["verlet"]
    assert payload["metrics"]["worstSolver"] == "euler"


def test_observed_convergence_orders() -> None:
    payload = run_experiment("timestep-sensitivity")
    orders = payload["metrics"]["observedOrders"]
    assert 0.6 < orders["euler"] < 1.4
    assert 1.8 < orders["verlet"] < 2.2
    assert 3.5 < orders["rk4"] < 4.5


def test_extreme_ratio_approaches_secondary_mass() -> None:
    payload = run_experiment("extreme-ratio")
    first = payload["series"][0]["y"][0]
    last = payload["series"][0]["y"][-1]
    assert first == pytest.approx(1.0, abs=2e-6)
    assert last == pytest.approx(0.5, abs=1e-9)
    assert payload["metrics"]["muOverM2AtOnePercent"] == pytest.approx(1.0 / 1.01)


def test_unknown_experiment_and_bad_parameters() -> None:
    with pytest.raises(ExperimentError):
        run_experiment("does-not-exist")
    with pytest.raises(ExperimentError):
        run_experiment("force-separation", {"rMin": 1e9, "rMax": 1e6})
    with pytest.raises(ExperimentError):
        run_experiment("force-separation", {"bogus": 1})
