#!/usr/bin/env python3
"""Generate the bundled offline demo data for the ORBITLAB web client.

Every value written here is produced by the real Python physics engine. The
frontend only falls back to these files when the FastAPI service cannot be
reached, and always labels them as offline demo data.

Run from the project root:

    python3 scripts/generate_frontend_demo.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
OUT = ROOT / "frontend" / "public" / "demo"
sys.path.insert(0, str(BACKEND))

from app.main import (  # noqa: E402
    _json_safe,
    calculator_reduced_mass,
    constants,
    experiments_index,
    presets,
)
from app.schemas import CalculatorRequest, PresetSimulationRequest  # noqa: E402
from experiments import list_experiments, run_experiment  # noqa: E402
from physics.presets import PRESETS  # noqa: E402


def write(name: str, payload: object) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / name
    path.write_text(json.dumps(payload, ensure_ascii=True, separators=(",", ":")))
    size_kb = path.stat().st_size / 1024
    print(f"wrote {path.relative_to(ROOT)} ({size_kb:.1f} KiB)")


def main() -> None:
    write("constants.json", _json_safe(constants()))
    write("presets.json", _json_safe(presets()))
    write("experiments_index.json", _json_safe(experiments_index()))

    # Demo reduced-mass calculation: one Earth mass and the Moon in Earth-mass units.
    demo_calc = calculator_reduced_mass(CalculatorRequest(m1=1.0, m2=0.0123, unit="earth"))
    write("calculator_demo.json", _json_safe(demo_calc))

    experiment_results = {}
    for entry in list_experiments():
        experiment_results[entry["id"]] = _json_safe(run_experiment(entry["id"], {}))
    write("experiments.json", {"results": experiment_results, "parameters": {}})

    simulations = {}
    comparisons = {}
    for preset_id in PRESETS:
        simulations[preset_id] = _json_safe(
            __import__("app.main", fromlist=["simulation_preset"]).simulation_preset(
                PresetSimulationRequest(presetId=preset_id)
            )
        )
        comparisons[preset_id] = _json_safe(
            __import__("app.main", fromlist=["simulation_compare"]).simulation_compare(
                PresetSimulationRequest(presetId=preset_id)
            )
        )
    write("simulations.json", {"presets": simulations})
    write("comparisons.json", {"presets": comparisons})


if __name__ == "__main__":
    main()
