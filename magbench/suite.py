"""Six benchmark dimensions and a separate local current-pulse workload."""

from hashlib import sha256
from statistics import median
from time import perf_counter_ns

import numpy as np

from . import evaluate as evaluate_physics
from . import film, generalization, pulse, texture, thermal, wall
from .core import SYSTEMS, VERSION as PHYSICS_VERSION, checked, summarize


VERSION = "MagBench-P2-v1"
DIMENSIONS = ("physics", "texture", "symmetry", "thermal", "generalization", "cost")
DIMENSION_CHOICES = (*DIMENSIONS, "all", "pulse")
_TEXTURE = ("mean_error", "excess", "zero_response", "amplitude")
_SYMMETRY = ("mirror", "resolved", "both", "one", "neither", "unresolved",
             "dual_accuracy", "mean_accuracy", "coverage")

# The same 20 requests start both measurement schedules. The short horizon
# also covers the other 76 inputs in a fixed order independent of the adapter.
_LONG = (48, 34, 65, 8, 17, 4, 74, 30, 95, 56, 52, 69, 21, 78, 87, 91, 82, 61, 47, 43)
_SHORT = _LONG + tuple(sorted(set(range(96)) - set(_LONG),
                              key=lambda i: sha256(str(i).encode()).digest()))


def _cost(call):
    """Median local latency of one complete, checked prediction at each horizon."""
    requests = generalization.inputs()
    outputs = np.empty((len(requests), 3, 32, 128), dtype=np.float32)
    metrics = {}

    def run(i, ps):
        m0, params, seed = requests[i]
        return call("film", m0, params, ps, seed).astype(np.float32)

    for ps, order in ((500, _SHORT), (5000, _LONG)):
        for _ in range(3):
            run(0, ps)
        elapsed = []
        for i in order:
            start = perf_counter_ns()
            field = run(i, ps)
            elapsed.append(perf_counter_ns() - start)
            if ps == 500:
                outputs[i] = field
        metrics[f"{ps}ps_L1_ms"] = median(elapsed) / 1e6
    metrics["E_B1"] = generalization.rms(outputs - generalization.base_reference())
    return metrics


def evaluate(predict, *, name="My model", dimension="all", system=None, stochastic=False):
    """Return one report. Selecting physics alone preserves the MB9-v1 format."""
    if dimension == "physics":
        return evaluate_physics(predict, name=name, system="all" if system is None else system,
                                stochastic=stochastic)
    if dimension not in DIMENSION_CHOICES:
        raise ValueError(f"Unknown dimension {dimension}")
    if system is not None:
        raise ValueError("--system is only valid with --dimension physics")
    if stochastic and dimension != "all":
        raise ValueError("--stochastic requires --dimension physics or all")
    if not callable(predict):
        raise TypeError("predict must be a callable")
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 64 or not name.isprintable():
        raise ValueError("Use a printable model name with 1 to 64 characters")

    name = name.strip()
    call = checked(predict)
    selected = DIMENSIONS if dimension == "all" else (dimension,)
    reports = {}
    if "physics" in selected:
        rows = film.evaluate(call, stochastic=stochastic)
        spin_rows, distribution = thermal.evaluate_with_spin(call)
        rows.extend(spin_rows)
        rows.extend(wall.evaluate(call))
        reports["physics"] = dict(
            protocol=PHYSICS_VERSION, model=name, systems=list(SYSTEMS),
            film_sampling="ensemble" if stochastic else "point",
            results=summarize(rows, SYSTEMS), cases=rows,
        )
    if "texture" in selected or "symmetry" in selected:
        shared = texture.evaluate(call)
        if "texture" in selected:
            reports["texture"] = {k: shared[k] for k in _TEXTURE}
        if "symmetry" in selected:
            reports["symmetry"] = {k: shared[k] for k in _SYMMETRY}
    if "thermal" in selected:
        reports["thermal"] = distribution if "physics" in selected else thermal.evaluate(call)
    if "generalization" in selected:
        reports["generalization"] = generalization.evaluate(call)
    if "cost" in selected:
        reports["cost"] = _cost(call)
    if "pulse" in selected:
        reports["pulse"] = pulse.evaluate(call)
    return dict(protocol=VERSION, model=name, dimensions=reports)
