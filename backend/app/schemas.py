"""Pydantic request and response models for the ORBITLAB API."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class Vec2(BaseModel):
    """A two-dimensional vector."""

    model_config = ConfigDict(extra="forbid")

    x: float
    y: float


class CalculatorRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    m1: float = Field(gt=0.0, description="Mass of body 1 in the selected unit")
    m2: float = Field(gt=0.0, description="Mass of body 2 in the selected unit")
    unit: Literal["kg", "g", "earth", "solar"] = "kg"

    @field_validator("m1", "m2")
    @classmethod
    def finite(cls, value: float) -> float:
        if value != value or value in (float("inf"), float("-inf")):
            raise ValueError("Mass must be a finite number.")
        return value


class SimulationRequest(BaseModel):
    """Initial conditions and numerical settings for a simulation run."""

    model_config = ConfigDict(extra="forbid")

    m1: float = Field(gt=0.0, description="Mass of body 1 (kg)")
    m2: float = Field(gt=0.0, description="Mass of body 2 (kg)")
    r1: Vec2 = Field(description="Initial position of body 1 (m)")
    r2: Vec2 = Field(description="Initial position of body 2 (m)")
    v1: Vec2 = Field(description="Initial velocity of body 1 (m/s)")
    v2: Vec2 = Field(description="Initial velocity of body 2 (m/s)")
    totalTime: float = Field(gt=0.0, description="Total simulated time (s)")
    dt: float = Field(gt=0.0, description="Integration time step (s)")
    solver: Literal["euler", "rk4", "verlet", "dop853"] = "rk4"
    G: float = Field(default=6.67430e-11, gt=0.0)
    rtol: float = Field(default=1e-10, gt=0.0)
    atol: float = Field(default=1e-12, gt=0.0)
    collisionRadius: float = Field(default=0.0, ge=0.0, description="Stop when the separation falls below this radius (m); 0 disables the check")
    sampleLimit: int = Field(default=900, ge=50, le=5000, description="Maximum number of stored samples")


class PresetSimulationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    presetId: str
    solver: Literal["euler", "rk4", "verlet", "dop853"] | None = None
    timeScale: float | None = Field(default=None, gt=0.0, le=50.0, description="Multiply the preset duration")
    stepScale: float | None = Field(default=None, gt=0.0, le=100.0, description="Multiply the preset time step")


class ExperimentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    parameters: dict[str, Any] = Field(default_factory=dict)
