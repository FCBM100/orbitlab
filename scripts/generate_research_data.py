#!/usr/bin/env python3
"""Run the ORBITLAB engine, persist experimental data and build report figures.

Outputs
-------
``results/json/``          full machine-readable results
``results/csv/``           tabular data (one CSV per experiment)
``results/plots/``         300 dpi PNG previews of every figure
``research/data/``         datasets used by the report
``research/figures/``      vector PDF figures for the report
``research/report/sections/values.tex``      generated LaTeX macros
``research/report/sections/tab_*.tex``       generated LaTeX tables

Run from anywhere:

    python3 scripts/generate_research_data.py
"""

from __future__ import annotations

import csv
import json
import math
import shutil
import sys
import time
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
sys.path.insert(0, str(BACKEND))

import matplotlib  # noqa: E402

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.patches import Arc, FancyArrowPatch  # noqa: E402

from experiments.experiments import EXPERIMENT_ORDER, run_experiment  # noqa: E402
from physics.constants import AU, G_SI, M_EARTH, M_MOON, M_SUN  # noqa: E402
from physics.presets import PRESETS  # noqa: E402
from physics.twobody import reduced_mass, reduced_mass_ratio  # noqa: E402
from solvers.simulation import SimulationConfig, compare_models, simulate_two_body  # noqa: E402

RESULTS_JSON = ROOT / "results" / "json"
RESULTS_CSV = ROOT / "results" / "csv"
RESULTS_PLOTS = ROOT / "results" / "plots"
RESEARCH_DATA = ROOT / "research" / "data"
FIGURES = ROOT / "research" / "figures"
SECTIONS = ROOT / "research" / "report" / "sections"

for directory in (RESULTS_JSON, RESULTS_CSV, RESULTS_PLOTS, RESEARCH_DATA, FIGURES, SECTIONS):
    directory.mkdir(parents=True, exist_ok=True)

# ---------------------------------------------------------------------------
# Plot styling — colour-blind safe, print-friendly palette
# ---------------------------------------------------------------------------
NAVY = "#12355B"
CYAN = "#0E7C86"
AMBER = "#C27C21"
RED = "#A63D40"
GREEN = "#3F7D4E"
GREY = "#6B7280"
BODY1 = "#12355B"
BODY2 = "#C27C21"
COM = "#0E7C86"
SOLVERS = {"euler": RED, "verlet": AMBER, "rk4": NAVY, "dop853": GREEN}

plt.rcParams.update(
    {
        "font.family": "serif",
        "font.serif": ["Liberation Serif", "DejaVu Serif"],
        "font.size": 9,
        "axes.labelsize": 9,
        "axes.titlesize": 10,
        "legend.fontsize": 8,
        "xtick.labelsize": 8,
        "ytick.labelsize": 8,
        "axes.edgecolor": "#1F2937",
        "axes.labelcolor": "#111827",
        "xtick.color": "#1F2937",
        "ytick.color": "#1F2937",
        "axes.grid": True,
        "grid.color": "#D1D5DB",
        "grid.linewidth": 0.6,
        "grid.alpha": 0.9,
        "lines.linewidth": 1.6,
        "figure.dpi": 150,
        "savefig.bbox": "tight",
        "savefig.pad_inches": 0.03,
        "axes.spines.top": False,
        "axes.spines.right": False,
        "mathtext.fontset": "stix",
    }
)


def save_figure(fig: plt.Figure, name: str) -> None:
    """Save a figure as vector PDF for the report and 300 dpi PNG for the app."""
    fig.savefig(FIGURES / f"{name}.pdf", format="pdf")
    fig.savefig(FIGURES / f"{name}.png", dpi=300, format="png")
    fig.savefig(RESULTS_PLOTS / f"{name}.png", dpi=300, format="png")
    plt.close(fig)


def write_csv(name: str, header: list[str], rows: list[list]) -> None:
    """Write a CSV file to ``results/csv`` and mirror it into ``research/data``."""
    for base in (RESULTS_CSV, RESEARCH_DATA):
        with (base / f"{name}.csv").open("w", newline="", encoding="utf-8") as handle:
            writer = csv.writer(handle)
            writer.writerow(header)
            writer.writerows(rows)


def write_json(name: str, payload: object) -> None:
    for base in (RESULTS_JSON, RESEARCH_DATA):
        with (base / f"{name}.json").open("w", encoding="utf-8") as handle:
            json.dump(payload, handle, indent=2, allow_nan=False)


# ---------------------------------------------------------------------------
# 1. Preset simulations and model comparison
# ---------------------------------------------------------------------------
SIM_PRESETS = ["circular", "elliptical", "parabolic", "hyperbolic", "equal-mass", "unequal-mass", "extreme-ratio", "earth-moon"]

simulations: dict[str, dict] = {}
for preset_id in SIM_PRESETS:
    preset = PRESETS[preset_id]
    config = SimulationConfig.from_preset(preset, sample_limit=1500)
    comparison = compare_models(config)
    simulations[preset_id] = {
        "comparison": comparison,
        "payload": comparison.to_dict(),
        "preset": preset,
    }
    # Export the relative trajectories of every preset.
    two_body_rows = [
        [float(t), float(r1[0]), float(r1[1]), float(r2[0]), float(r2[1]), float(sep), float(energy), float(L)]
        for t, r1, r2, sep, energy, L in zip(
            comparison.two_body.time,
            comparison.two_body.r1,
            comparison.two_body.r2,
            comparison.two_body.separation,
            comparison.two_body.energy,
            comparison.two_body.angular_momentum,
        )
    ]
    write_csv(
        f"preset_{preset_id.replace('-', '_')}",
        ["time_s", "r1x_m", "r1y_m", "r2x_m", "r2y_m", "separation_m", "energy_J", "angular_momentum_kg_m2_s"],
        two_body_rows,
    )
    print(
        f"[preset] {preset_id:14s} class={comparison.two_body.elements_initial.classification:10s} "
        f"max dR={comparison.statistics['maxPositionDifference']:.3e} m  "
        f"energy drift={comparison.two_body.energy_drift()}  runtime={comparison.runtime_ms:.0f} ms"
    )

write_json("presets_comparison", {key: value["payload"] for key, value in simulations.items()})

# ---------------------------------------------------------------------------
# 2. Experiments
# ---------------------------------------------------------------------------
experiments: dict[str, dict] = {}
for experiment_id in EXPERIMENT_ORDER:
    payload = run_experiment(experiment_id)
    experiments[experiment_id] = payload
    columns = payload["table"]["columns"]
    rows = [[row.get(key) for key in payload["table"]["rows"][0].keys()] for row in payload["table"]["rows"]]
    write_csv(experiment_id.replace("-", "_"), columns, rows)
    print(f"[experiment] {experiment_id:24s} {payload['durationMs']:.0f} ms")

write_json("experiments", experiments)

# ---------------------------------------------------------------------------
# 3. Derived reference numbers used by the report
# ---------------------------------------------------------------------------
earth_moon = simulations["earth-moon"]
mu_em = reduced_mass(M_EARTH, M_MOON)
ratio_em = reduced_mass_ratio(M_EARTH, M_MOON)
extreme = simulations["extreme-ratio"]
extreme_cfg = extreme["comparison"].config
V: dict[str, str] = {}


def fmt(value: float, digits: int = 3) -> str:
    """Format a number as a LaTeX math expression."""
    if value == 0:
        return "0"
    exponent = int(math.floor(math.log10(abs(value))))
    if -2 <= exponent <= 3:
        decimals = max(0, digits - 1 - exponent)
        return f"{value:.{decimals}f}"
    mantissa = value / (10 ** exponent)
    return f"{mantissa:.{digits - 1}f}\\times10^{{{exponent}}}"


def sci(value: float, digits: int = 2) -> str:
    """Always use scientific notation (for very small numbers)."""
    exponent = int(math.floor(math.log10(abs(value))))
    mantissa = value / (10 ** exponent)
    return f"{mantissa:.{digits - 1}f}\\times10^{{{exponent}}}"


def pct(value: float, digits: int = 2) -> str:
    return f"{value * 100:.{digits}f}\\%"


V["MuEarthMoon"] = fmt(mu_em, 3)
V["MuEarthMoonRatio"] = f"{ratio_em:.4f}"
V["MuEarthMoonRatioPct"] = pct(ratio_em)
V["MuOverMoon"] = f"{mu_em / M_MOON:.4f}"
V["EqualMuOverM"] = f"{reduced_mass_ratio(1.0, 1.0):.2f}"
V["TotalEarthMoon"] = fmt(M_EARTH + M_MOON, 4)
V["ReducedGeneral"] = "0.25"
V["ExtremeRatio"] = fmt(extreme_cfg.m2 / extreme_cfg.m1, 1)
V["ExtremeMuOverM"] = sci(reduced_mass_ratio(extreme_cfg.m1, extreme_cfg.m2), 3)
V["ExtremeMu"] = fmt(extreme_cfg.reduced_mass, 3)
V["ExtremeSecondaryMass"] = fmt(extreme_cfg.m2, 3)
V["ExtremeSecondaryMassFraction"] = sci(extreme_cfg.m2 / (extreme_cfg.m1 + extreme_cfg.m2), 3)

V["EarthMoonPeriodDays"] = f"{earth_moon['comparison'].config.total_time / 86400.0:.2f}"
V["EllipticalE"] = f"{simulations['elliptical']['comparison'].two_body.elements_initial.eccentricity:.4f}"
V["EllipticalAAU"] = f"{simulations['elliptical']['comparison'].two_body.elements_initial.semi_major_axis / AU:.4f}"
V["EllipticalPeriAU"] = f"{simulations['elliptical']['comparison'].two_body.elements_initial.periapsis / AU:.4f}"
V["HyperbolicE"] = f"{simulations['hyperbolic']['comparison'].two_body.elements_initial.eccentricity:.4f}"
V["HyperbolicSpeedRatio"] = "1.50"
V["ParabolicE"] = f"{simulations['parabolic']['comparison'].two_body.elements_initial.eccentricity:.4f}"
V["CircularSpeed"] = fmt(math.sqrt(G_SI * (M_SUN + M_EARTH) / AU), 5)
V["EscapeSpeed"] = fmt(math.sqrt(2 * G_SI * (M_SUN + M_EARTH) / AU), 5)

for key, preset_id in (("EarthMoon", "earth-moon"), ("Elliptical", "elliptical"), ("Circular", "circular"), ("Hyperbolic", "hyperbolic"), ("Equal", "equal-mass"), ("Unequal", "unequal-mass"), ("Extreme", "extreme-ratio"), ("Parabolic", "parabolic")):
    stats = simulations[preset_id]["comparison"].statistics
    V[f"PosDiff{key}"] = sci(max(stats["maxPositionDifference"], 1e-300), 3)
    V[f"VelDiff{key}"] = sci(max(stats["maxVelocityDifference"], 1e-300), 3)
    V[f"MeanPosDiff{key}"] = sci(max(stats["meanPositionDifference"], 1e-300), 3)

# Integrator experiments
energy_exp = experiments["energy-conservation"]
momentum_exp = experiments["angular-momentum"]
integrator_exp = experiments["integrator-comparison"]
timestep_exp = experiments["timestep-sensitivity"]
force_exp = experiments["force-separation"]
velocity_exp = experiments["velocity-orbit"]
extreme_exp = experiments["extreme-ratio"]
ratio_exp = experiments["reduced-mass-ratio"]

SOLVER_MACRO = {"euler": "Euler", "verlet": "Verlet", "rk4": "RKfour", "dop853": "DOP"}

for row in energy_exp["table"]["rows"]:
    V[f"DriftE{SOLVER_MACRO[row['solver']]}"] = sci(max(row["maxRelativeError"], 1e-300), 2)
    V[f"FinalDriftE{SOLVER_MACRO[row['solver']]}"] = sci(max(row["finalRelativeError"], 1e-300), 2)
for row in momentum_exp["table"]["rows"]:
    V[f"DriftL{SOLVER_MACRO[row['solver']]}"] = sci(max(row["maxRelativeError"], 1e-300), 2)
for row in integrator_exp["table"]["rows"]:
    V[f"IntErr{SOLVER_MACRO[row['solver']]}"] = sci(max(row["maxPositionError_m"], 1e-300), 3)
    V[f"IntMean{SOLVER_MACRO[row['solver']]}"] = sci(max(row["meanPositionError_m"], 1e-300), 3)
    V[f"IntRuntime{SOLVER_MACRO[row['solver']]}"] = f"{row['runtimeMs']:.1f}"
V["IntRatio"] = sci(integrator_exp["metrics"]["accuracyRatio"], 2)
V["ForceExponent"] = f"{force_exp['metrics']['fittedExponent']:.6f}"
V["ForceAtRMin"] = sci(force_exp["metrics"]["forceAtRMin"], 3)
V["ForceAtRMax"] = sci(force_exp["metrics"]["forceAtRMax"], 3)
V["OrderEuler"] = f"{timestep_exp['metrics']['observedOrders']['euler']:.2f}"
V["OrderVerlet"] = f"{timestep_exp['metrics']['observedOrders']['verlet']:.2f}"
V["OrderRKfour"] = f"{timestep_exp['metrics']['observedOrders']['rk4']:.2f}"
V["EscapeRatio"] = f"{velocity_exp['metrics']['escapeRatio']:.4f}"
V["CircularSpeedVector"] = fmt(velocity_exp["metrics"]["circularSpeed_m_s"], 5)
V["EscapeSpeedVector"] = fmt(velocity_exp["metrics"]["escapeSpeed_m_s"], 5)
V["ExtremeApproxOnePct"] = f"{extreme_exp['metrics']['muOverM2AtOnePercent']:.4f}"
V["MoonMassRatio"] = f"{extreme_exp['metrics']['moonMassRatio']:.4f}"
V["RatioPeak"] = f"{max(ratio_exp['series'][0]['y']):.4f}"
V["RatioExtremeLow"] = sci(ratio_exp['series'][0]['y'][0], 3)

# Numerical values that appear in the text as tables of results are generated
# directly into LaTeX below, so only scalar macros live here.
values_tex = "\n".join(f"\\newcommand{{\\V{name}}}{{\\ensuremath{{{value}}}}}" for name, value in V.items())
(SECTIONS / "values.tex").write_text(
    "% AUTO-GENERATED by scripts/generate_research_data.py — do not edit by hand.\n" + values_tex + "\n",
    encoding="utf-8",
)

# ---------------------------------------------------------------------------
# 4. Generated LaTeX tables
# ---------------------------------------------------------------------------
def write_tex(name: str, content: str) -> None:
    (SECTIONS / name).write_text(content, encoding="utf-8")


def num_sci(value: float, digits: int = 2) -> str:
    if value == 0:
        return "0"
    exponent = int(math.floor(math.log10(abs(value))))
    mantissa = value / (10 ** exponent)
    return f"${mantissa:.{digits - 1}f}\\times10^{{{exponent}}}$"


def num_fixed(value: float, digits: int = 3) -> str:
    return f"{value:,.{digits}f}".replace(",", "{,}")


# Table 1 — preset initial conditions and orbit classification
rows = []
for preset_id in ("circular", "elliptical", "parabolic", "hyperbolic", "equal-mass", "unequal-mass", "extreme-ratio", "earth-moon"):
    item = simulations[preset_id]["comparison"]
    el = item.two_body.elements_initial
    preset = PRESETS[preset_id]
    r0 = math.dist(preset.r1, preset.r2)
    v_rel = math.dist(preset.v1, preset.v2)
    v_circ = math.sqrt(G_SI * (preset.m1 + preset.m2) / r0)
    rows.append(
        f"{preset.name} & {num_sci(preset.m1, 3)} & {num_sci(preset.m2, 3)} & {num_sci(r0, 3)} & "
        f"{v_rel / v_circ:.3f} & {num_sci(el.specific_energy, 2)} & {el.eccentricity or 0.0:.3f} & {el.classification.capitalize()} \\\\"
    )
write_tex(
    "tab_presets.tex",
    "\\begin{tabular}{@{}lrrrrrrl@{}}\n\\toprule\n"
    "System & $m_1$ (kg) & $m_2$ (kg) & $r_0$ (m) & $v_0/v_{\\mathrm{circ}}$ & $\\epsilon$ (J/kg) & $e$ & Class \\\\\n\\midrule\n"
    + "\n".join(rows)
    + "\n\\bottomrule\n\\end{tabular}\n",
)

# Table 2 — reduced mass values
rm_rows = []
for label, m1, m2 in (
    ("Earth--Moon", M_EARTH, M_MOON),
    ("Equal masses ($10^{30}$ kg each)", 1.0e30, 1.0e30),
    ("Unequal binary", 4.0e30, 2.0e29),
    ("Extreme ratio", 1.98847e30, 6.77627e22),
):
    mu = reduced_mass(m1, m2)
    mu_over_M = mu / (m1 + m2)
    mu_over_m2 = mu / m2
    mu_M_tex = num_sci(mu_over_M, 3) if mu_over_M < 1.0e-3 else f"{mu_over_M:.4f}"
    mu_m2_tex = f"{mu_over_m2:.8f}" if mu_over_m2 > 0.999 else f"{mu_over_m2:.4f}"
    rm_rows.append(
        f"{label} & {num_sci(m1, 3)} & {num_sci(m2, 3)} & {num_sci(mu, 3)} & {mu_M_tex} & {mu_m2_tex} \\\\"
    )
write_tex(
    "tab_reduced_mass.tex",
    "\\begin{tabular}{@{}lrrrrr@{}}\n\\toprule\n"
    "System & $m_1$ (kg) & $m_2$ (kg) & $\\mu$ (kg) & $\\mu/M$ & $\\mu/m_2$ \\\\\n\\midrule\n"
    + "\n".join(rm_rows)
    + "\n\\bottomrule\n\\end{tabular}\n",
)

# Table 3 — integrator comparison (accuracy against DOP853 reference, T/500)
int_rows = []
for row in sorted(integrator_exp["table"]["rows"], key=lambda r: r["maxPositionError_m"]):
    int_rows.append(
        f"{row['solver'].upper() if row['solver'] == 'rk4' else row['solver'].capitalize()} & {num_sci(row['maxPositionError_m'], 3)} & "
        f"{num_sci(row['meanPositionError_m'], 3)} & {num_sci(row['finalPositionError_m'], 3)} & {row['runtimeMs']:.1f} \\\\"
    )
write_tex(
    "tab_integrators.tex",
    "\\begin{tabular}{@{}lrrrr@{}}\n\\toprule\n"
    "Solver & Max $|\\Delta \\vec r_1|$ (m) & Mean $|\\Delta \\vec r_1|$ (m) & Final $|\\Delta \\vec r_1|$ (m) & Runtime (ms) \\\\\n\\midrule\n"
    + "\n".join(int_rows)
    + "\n\\bottomrule\n\\end{tabular}\n",
)

# Table 4 — conservation of energy and angular momentum
cons_rows = []
energy_by_solver = {row["solver"]: row for row in energy_exp["table"]["rows"]}
momentum_by_solver = {row["solver"]: row for row in momentum_exp["table"]["rows"]}
for solver in ("euler", "verlet", "rk4", "dop853"):
    label = {"euler": "Euler", "verlet": "Verlet", "rk4": "RK4", "dop853": "DOP853"}[solver]
    e_row = energy_by_solver[solver]
    l_row = momentum_by_solver[solver]
    cons_rows.append(
        f"{label} & {num_sci(e_row['maxRelativeError'], 2)} & {num_sci(e_row['finalRelativeError'], 2)} & "
        f"{num_sci(l_row['maxRelativeError'], 2)} & {num_sci(l_row['finalRelativeError'], 2)} \\\\"
    )
write_tex(
    "tab_conservation.tex",
    "\\begin{tabular}{@{}lrrrr@{}}\n\\toprule\n"
    "Solver & Max $|\\Delta E|/|E_0|$ & Final $|\\Delta E|/|E_0|$ & Max $|\\Delta L|/|L_0|$ & Final $|\\Delta L|/|L_0|$ \\\\\n\\midrule\n"
    + "\n".join(cons_rows)
    + "\n\\bottomrule\n\\end{tabular}\n",
)

# Table 5 — model comparison statistics
cmp_rows = []
for preset_id, label in (
    ("earth-moon", "Earth--Moon"),
    ("circular", "Circular"),
    ("elliptical", "Elliptical"),
    ("parabolic", "Parabolic"),
    ("hyperbolic", "Hyperbolic"),
    ("equal-mass", "Equal mass"),
    ("unequal-mass", "Unequal mass"),
    ("extreme-ratio", "Extreme ratio"),
):
    stats = simulations[preset_id]["comparison"].statistics
    cmp_rows.append(
        f"{label} & {len(simulations[preset_id]['comparison'].two_body.time) - 1} & "
        f"{num_sci(stats['maxPositionDifference'], 2)} & {num_sci(stats['meanPositionDifference'], 2)} & "
        f"{num_sci(stats['maxVelocityDifference'], 2)} \\\\"
    )
write_tex(
    "tab_comparison.tex",
    "\\begin{tabular}{@{}lrrrr@{}}\n\\toprule\n"
    "System & Steps & Max $|\\Delta \\vec r|$ (m) & Mean $|\\Delta \\vec r|$ (m) & Max $|\\Delta \\vec v|$ (m/s) \\\\\n\\midrule\n"
    + "\n".join(cmp_rows)
    + "\n\\bottomrule\n\\end{tabular}\n",
)

# ---------------------------------------------------------------------------
# 5. Figures
# ---------------------------------------------------------------------------
def arrow(ax: plt.Axes, start: tuple[float, float], end: tuple[float, float], color: str, label: str | None = None, lw: float = 1.4, style: str = "-|>", offset: tuple[float, float] = (0.0, 0.0)) -> None:
    patch = FancyArrowPatch(start, end, arrowstyle=style, mutation_scale=11, color=color, lw=lw, shrinkA=0, shrinkB=0)
    ax.add_patch(patch)
    if label:
        mid = ((start[0] + end[0]) / 2 + offset[0], (start[1] + end[1]) / 2 + offset[1])
        ax.text(*mid, label, color=color, fontsize=9, ha="center", va="center")


# --- Figure 1: two-body geometry and centre-of-mass coordinates -------------
fig, axes = plt.subplots(1, 2, figsize=(6.4, 2.5))
ax = axes[0]
ax.set_title("(a) Two-body system and interaction forces")
m1_pos, m2_pos = np.array([-1.5, 0.6]), np.array([1.7, -0.3])
origin = np.array([0.0, -1.2])
arrow(ax, origin, m1_pos, GREY, "$\\vec r_1$", lw=1.0, offset=(-0.15, 0.05))
arrow(ax, origin, m2_pos, GREY, "$\\vec r_2$", lw=1.0, offset=(0.15, 0.05))
arrow(ax, m1_pos, m2_pos, NAVY, "$\\vec r=\\vec r_1-\\vec r_2$", lw=1.2, offset=(0.0, 0.2))
ax.scatter(*m1_pos, s=170, color=BODY1, zorder=5)
ax.scatter(*m2_pos, s=95, color=BODY2, zorder=5)
ax.text(m1_pos[0] - 0.12, m1_pos[1] + 0.18, "$m_1$", ha="center", color=BODY1, fontsize=10)
ax.text(m2_pos[0] + 0.05, m2_pos[1] + 0.2, "$m_2$", ha="center", color=BODY2, fontsize=10)
arrow(ax, m1_pos, m1_pos + np.array([0.55, -0.2]), RED, "$\\vec F_{12}$", lw=1.2, offset=(-0.05, 0.14))
arrow(ax, m2_pos, m2_pos + np.array([-0.55, 0.2]), RED, "$\\vec F_{21}$", lw=1.2, offset=(0.05, 0.14))
ax.scatter(*origin, s=18, color=GREY, zorder=5)
ax.text(origin[0] + 0.08, origin[1] - 0.14, "$O$", color=GREY)
ax.set_xlim(-2.4, 2.5)
ax.set_ylim(-1.7, 1.6)
ax.set_aspect("equal")
ax.axis("off")

ax = axes[1]
ax.set_title("(b) Centre-of-mass coordinates")
R = np.array([0.0, 0.0])
r1 = np.array([-1.35, 0.78])
r2 = np.array([1.22, -0.62])
arrow(ax, R, r1, NAVY, lw=1.6)
arrow(ax, R, r2, AMBER, lw=1.6)
ax.plot([r1[0], r2[0]], [r1[1], r2[1]], color="#9CA3AF", lw=0.9, ls="--")
ax.scatter(*r1, s=170, color=BODY1, zorder=5)
ax.scatter(*r2, s=95, color=BODY2, zorder=5)
ax.scatter(*R, s=60, color=COM, zorder=6, marker="D")
ax.text(r1[0] - 0.05, r1[1] + 0.22, "$m_1$", color=BODY1, ha="center", fontsize=10)
ax.text(r2[0] + 0.17, r2[1] + 0.02, "$m_2$", color=BODY2, ha="center", fontsize=10)
ax.text(-0.85, 0.62, "$\\vec r_1=\\vec R+\\frac{m_2}{M}\\vec r$", color=NAVY, fontsize=9)
ax.text(0.30, -0.86, "$\\vec r_2=\\vec R-\\frac{m_1}{M}\\vec r$", color=AMBER, fontsize=9)
ax.text(0.10, -0.18, "$\\vec R$", color=COM, fontsize=10)
ax.set_xlim(-1.9, 1.9)
ax.set_ylim(-1.1, 1.2)
ax.set_aspect("equal")
ax.axis("off")
fig.tight_layout()
save_figure(fig, "fig01_two_body_geometry")

# --- Figure 2: circular and elliptical relative trajectories ---------------
fig, axes = plt.subplots(1, 2, figsize=(6.4, 2.7))
for ax, preset_id, title in ((axes[0], "circular", "(a) Circular orbit"), (axes[1], "elliptical", "(b) Elliptical orbit")):
    comp = simulations[preset_id]["comparison"]
    rel = comp.two_body.relative / AU
    ax.plot(rel[:, 0], rel[:, 1], color=NAVY)
    ax.scatter([0], [0], color=AMBER, marker="*", s=90, zorder=5, label="Primary focus")
    ax.scatter(rel[0, 0], rel[0, 1], color=RED, s=26, zorder=6, label="Initial relative position")
    ax.set_title(title)
    ax.set_xlabel("$x$ (AU)")
    ax.set_ylabel("$y$ (AU)")
    ax.set_aspect("equal")
    ax.legend(loc="lower center", frameon=True, facecolor="white", framealpha=0.9, edgecolor="none", fontsize=7.5)
    ax.set_xlim(-1.25, 1.25)
    ax.set_ylim(-1.32, 1.2)
fig.tight_layout()
save_figure(fig, "fig02_orbits")

# --- Figure 3: two-body vs reduced-mass relative trajectory ----------------
fig, axes = plt.subplots(1, 2, figsize=(6.4, 2.95))
comp = simulations["elliptical"]["comparison"]
rel = comp.two_body.relative / AU
red = comp.reduced.r / AU
ax = axes[0]
ax.plot(rel[:, 0], rel[:, 1], color=NAVY, label="Two-body relative $\\vec r_1-\\vec r_2$")
ax.plot(red[::30, 0], red[::30, 1], "o", ms=3.4, mfc="none", mec=AMBER, mew=1.0, label="Reduced-mass $\\vec r$")
ax.set_title("(a) Relative trajectories coincide")
ax.set_xlabel("$x$ (AU)")
ax.set_ylabel("$y$ (AU)")
ax.set_aspect("equal")
ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.3), frameon=False, fontsize=7.5, ncol=1)
ax = axes[1]
t_norm = comp.time / comp.time[-1]
diff = np.maximum(comp.position_difference, 1e-18)
ax.semilogy(t_norm, diff, color=NAVY)
ax.set_title("(b) Position difference $|\\Delta\\vec r(t)|$")
ax.set_xlabel("$t/T$")
ax.set_ylabel("$|\\Delta \\vec r|$ (m)")
ax.set_ylim(1e-4, 1e-1)
fig.tight_layout()
save_figure(fig, "fig03_model_comparison")

# --- Figure 4: reduced mass and inverse-square law -------------------------
fig, axes = plt.subplots(1, 2, figsize=(6.4, 2.6))
ax = axes[0]
ratio_series = ratio_exp["series"]
ax.semilogx(ratio_series[0]["x"], ratio_series[0]["y"], color=NAVY, label="$\\mu/M$")
ax.semilogx(ratio_series[1]["x"], ratio_series[1]["y"], color=AMBER, label="$\\mu/m_2$")
ax.axhline(0.25, color=GREY, ls=":", lw=1.0)
ax.text(2e-3, 0.263, "$\\mu/M=1/4$ (equal masses)", color=GREY, fontsize=7.5)
ax.set_title("(a) Reduced mass versus mass ratio")
ax.set_xlabel("$m_2/m_1$")
ax.set_ylabel("Dimensionless ratio")
ax.set_ylim(0, 1.08)
ax.legend(loc="center right", frameon=False)
ax = axes[1]
fx, fy = np.array(force_exp["series"][0]["x"]), np.array(force_exp["series"][0]["y"])
ax.loglog(fx, fy, color=NAVY, label="$F=Gm_1m_2/r^2$")
fitted = np.exp(np.polyval(np.polyfit(np.log(fx), np.log(fy), 1), np.log(fx)))
ax.loglog(fx[::4], fitted[::4], "o", ms=3.4, mfc="none", mec=AMBER, label=f"Fit: slope $= {force_exp['metrics']['fittedExponent']:.3f}$")
ax.set_title("(b) Gravitational force versus separation")
ax.set_xlabel("Separation $r$ (m)")
ax.set_ylabel("Force $F$ (N)")
ax.legend(loc="lower left", frameon=False, fontsize=7.5)
fig.tight_layout()
save_figure(fig, "fig04_laws")

# --- Figure 5: conservation of energy and angular momentum -----------------
fig, axes = plt.subplots(1, 2, figsize=(6.4, 2.95))
energy_rows = {row["solver"]: row for row in energy_exp["table"]["rows"]}
momentum_rows = {row["solver"]: row for row in momentum_exp["table"]["rows"]}


def series_for(payload: dict, label: str) -> dict:
    return next(item for item in payload["series"] if item["label"] == label)


ax = axes[0]
for solver in ("euler", "verlet", "rk4", "dop853"):
    series = series_for(energy_exp, solver)
    label = {"euler": "Euler", "verlet": "Verlet", "rk4": "RK4", "dop853": "DOP853"}[solver]
    ax.semilogy(series["x"], series["y"], color=SOLVERS[solver], label=label)
ax.set_title("(a) Relative energy error")
ax.set_xlabel("$t/T$")
ax.set_ylabel("$|E(t)-E_0|/|E_0|$")
ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.3), ncol=4, frameon=False, fontsize=7.5, columnspacing=1.0, handlelength=1.4)
ax = axes[1]
for solver in ("euler", "verlet", "rk4", "dop853"):
    series = series_for(momentum_exp, solver)
    label = {"euler": "Euler", "verlet": "Verlet", "rk4": "RK4", "dop853": "DOP853"}[solver]
    ax.semilogy(series["x"], series["y"], color=SOLVERS[solver], label=label)
ax.set_title("(b) Relative angular-momentum error")
ax.set_xlabel("$t/T$")
ax.set_ylabel("$|L(t)-L_0|/|L_0|$")
ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.3), ncol=4, frameon=False, fontsize=7.5, columnspacing=1.0, handlelength=1.4)
fig.tight_layout()
save_figure(fig, "fig05_conservation")

# --- Figure 6: convergence and integrator accuracy -------------------------
fig, axes = plt.subplots(1, 2, figsize=(6.4, 2.6))
ax = axes[0]
for solver in ("euler", "verlet", "rk4"):
    series = series_for(timestep_exp, solver)
    ax.loglog(series["x"], series["y"], "o-", ms=3.5, color=SOLVERS[solver], label=f"{solver.capitalize()} (slope {timestep_exp['metrics']['observedOrders'][solver]:.2f})")
ax.set_title("(a) Global error versus time step")
ax.set_xlabel("Time step $\\Delta t$ (s)")
ax.set_ylabel("Max $|\\Delta \\vec r_1|$ (m)")
ax.legend(loc="lower right", frameon=True, facecolor="white", framealpha=0.92, edgecolor="none", fontsize=7)
ax = axes[1]
names = ["Euler", "Verlet", "RK4"]
values = [next(row["maxPositionError_m"] for row in integrator_exp["table"]["rows"] if row["solver"] == s) for s in ("euler", "verlet", "rk4")]
colors = [SOLVERS["euler"], SOLVERS["verlet"], SOLVERS["rk4"]]
ax.bar(names, values, color=colors, width=0.58)
ax.set_yscale("log")
ax.set_title("(b) Error against DOP853 reference")
ax.set_ylabel("Max $|\\Delta \\vec r_1|$ (m)")
def mpl_sci(value: float, digits: int = 2) -> str:
    exponent = int(math.floor(math.log10(abs(value))))
    mantissa = value / (10 ** exponent)
    return f"${mantissa:.{digits - 1}f}\\times10^{{{exponent}}}$"


for index, value in enumerate(values):
    ax.text(index, value * 1.4, mpl_sci(value), ha="center", fontsize=7)
fig.tight_layout()
save_figure(fig, "fig06_convergence")

# ---------------------------------------------------------------------------
# 6. Verification summary (used by the app's Analysis page and the report)
# ---------------------------------------------------------------------------
summary = {
    "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    "presets": {pid: {"classification": simulations[pid]["comparison"].two_body.elements_initial.classification, "maxPositionDifference_m": simulations[pid]["comparison"].statistics["maxPositionDifference"], "energyDrift": simulations[pid]["comparison"].two_body.energy_drift(), "angularMomentumDrift": simulations[pid]["comparison"].two_body.angular_momentum_drift()} for pid in SIM_PRESETS},
    "experimentMetrics": {eid: experiments[eid]["metrics"] for eid in EXPERIMENT_ORDER},
    "values": V,
}
write_json("research_summary", summary)

print("Research data, figures, tables and LaTeX values generated successfully.")
