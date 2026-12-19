"""Shared pytest fixtures and import path configuration."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from physics.presets import PRESETS  # noqa: E402
from solvers.simulation import SimulationConfig  # noqa: E402


@pytest.fixture()
def earth_moon_config() -> SimulationConfig:
    return SimulationConfig.from_preset(PRESETS["earth-moon"])


@pytest.fixture()
def circular_config() -> SimulationConfig:
    return SimulationConfig.from_preset(PRESETS["circular"])
