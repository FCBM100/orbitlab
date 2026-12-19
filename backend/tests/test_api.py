"""API tests using FastAPI's in-process test client."""

from __future__ import annotations

import json
import math

import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_reports_ok() -> None:
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["version"]


def test_constants_expose_gravitational_constant() -> None:
    body = client.get("/api/constants").json()
    assert body["G"] == pytest.approx(6.67430e-11)
    assert body["units"].startswith("SI")
    assert {solver["id"] for solver in body["solvers"]} == {"euler", "rk4", "verlet", "dop853"}


def test_presets_are_listed() -> None:
    body = client.get("/api/presets").json()
    ids = {preset["id"] for preset in body["presets"]}
    assert {"circular", "elliptical", "parabolic", "hyperbolic", "equal-mass", "unequal-mass", "extreme-ratio"} <= ids
    for preset in body["presets"]:
        assert preset["name"] and preset["description"]
        assert preset["totalTime"] > 0 and preset["dt"] > 0


def test_calculator_returns_steps_and_results() -> None:
    response = client.post("/api/calculator/reduced-mass", json={"m1": 5.9722e24, "m2": 7.342e22, "unit": "kg"})
    assert response.status_code == 200
    body = response.json()
    assert body["results"]["reducedMass"] == pytest.approx(7.252836334404081e22, rel=1e-12)
    assert body["results"]["totalMass"] == pytest.approx(5.9722e24 + 7.342e22)
    assert len(body["steps"]) == 5
    assert all(step["title"].startswith("Step") for step in body["steps"])


def test_calculator_unit_conversion() -> None:
    kg = client.post("/api/calculator/reduced-mass", json={"m1": 2.0, "m2": 3.0, "unit": "kg"}).json()
    grams = client.post("/api/calculator/reduced-mass", json={"m1": 2000.0, "m2": 3000.0, "unit": "g"}).json()
    assert grams["results"]["reducedMass"] == pytest.approx(kg["results"]["reducedMass"], rel=1e-12)
    solar = client.post("/api/calculator/reduced-mass", json={"m1": 1.0, "m2": 1.0, "unit": "solar"}).json()
    assert solar["results"]["reducedToTotalRatio"] == pytest.approx(0.25)


@pytest.mark.parametrize("bad", [{"m1": 0, "m2": 1, "unit": "kg"}, {"m1": -1, "m2": 1, "unit": "kg"}, {"m1": 1, "m2": 1, "unit": "stone"}])
def test_calculator_rejects_invalid_input(bad: dict) -> None:
    assert client.post("/api/calculator/reduced-mass", json=bad).status_code == 422


def test_preset_simulation_returns_real_series() -> None:
    response = client.post("/api/simulation/preset", json={"presetId": "earth-moon", "solver": "rk4"})
    assert response.status_code == 200
    body = response.json()
    series = body["series"]
    assert len(series["time"]) == len(series["r1"]) == len(series["r2"]) == len(series["energy"])
    assert series["time"][0] == 0.0
    assert series["time"][-1] == pytest.approx(body["config"]["totalTime"], rel=1e-9)
    assert body["reducedMass"] == pytest.approx(7.252836334404081e22, rel=1e-12)
    assert body["elementsInitial"]["classification"] == "circular"
    assert "reducedModel" in body and len(body["reducedModel"]["relative"]) == len(series["time"])
    # The separation stays close to the initial value for a circular preset.
    sep = series["separation"]
    assert max(sep) / min(sep) < 1.001


def test_unknown_preset_is_404() -> None:
    response = client.post("/api/simulation/preset", json={"presetId": "nope"})
    assert response.status_code == 404
    assert "nope" in response.json()["detail"]


def test_preset_validation_errors_are_english() -> None:
    response = client.post("/api/simulation/preset", json={"presetId": "circular", "stepScale": 1e6})
    assert response.status_code == 422
    assert "steps" in json.dumps(response.json()["detail"]).lower()


def test_experiments_endpoints() -> None:
    listing = client.get("/api/experiments").json()
    assert len(listing["experiments"]) == 8
    for item in listing["experiments"]:
        response = client.post(f"/api/experiments/{item['id']}/run", json={})
        assert response.status_code == 200, item["id"]
        payload = response.json()
        assert payload["id"] == item["id"]
        assert payload["series"] and payload["table"]["rows"]

    bad = client.post("/api/experiments/unknown/run", json={})
    assert bad.status_code == 422
    bad_params = client.post("/api/experiments/force-separation/run", json={"parameters": {"rMin": 10, "rMax": 1}})
    assert bad_params.status_code == 422


def test_two_body_and_reduced_endpoints_agree() -> None:
    config = {
        "m1": 5.0e24,
        "m2": 2.0e24,
        "r1": {"x": -3.0e8, "y": 0.0},
        "r2": {"x": 2.0e8, "y": 0.0},
        "v1": {"x": 0.0, "y": 4000.0},
        "v2": {"x": 0.0, "y": -1500.0},
        "totalTime": 2.0e5,
        "dt": 200.0,
        "solver": "rk4",
        "sampleLimit": 200,
    }
    body = client.post("/api/simulation/two-body", json=config).json()
    reduced = client.post("/api/simulation/reduced-mass", json=config).json()
    assert body["model"] == "two-body" and reduced["model"] == "reduced-mass"
    # Compare the relative trajectories returned by both endpoints.
    diff = max(math.dist(a, b) for a, b in zip(body["series"]["relative"], reduced["series"]["relative"]))
    assert diff < 1e-6 * max(math.hypot(*p) for p in body["series"]["relative"])


def test_invalid_simulation_config_returns_422() -> None:
    response = client.post(
        "/api/simulation/two-body",
        json={
            "m1": 1.0,
            "m2": -2.0,
            "r1": {"x": 0, "y": 0},
            "r2": {"x": 1, "y": 0},
            "v1": {"x": 0, "y": 0},
            "v2": {"x": 0, "y": 0},
            "totalTime": 10,
            "dt": 0.1,
        },
    )
    assert response.status_code == 422


def test_compare_endpoint_statistics() -> None:
    response = client.post("/api/simulation/compare", json={"presetId": "elliptical", "solver": "rk4"})
    assert response.status_code == 200
    body = response.json()
    assert body["statistics"]["maxPositionDifference"] >= 0
    assert body["statistics"]["samples"] > 100
    assert len(body["series"]["positionDifference"]) == body["statistics"]["samples"]
