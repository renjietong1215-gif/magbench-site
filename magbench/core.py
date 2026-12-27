"""Common scoring and prediction contract for MagBench MB9-v1."""
import math

import numpy as np

VERSION = "MB9-v1"
SYSTEMS = {"film": (1, 2, 3), "spin": (4, 5, 6), "wall": (7, 8, 9)}
COUNTS = (48, 48, 48, 6, 1, 6, 24, 30, 24)
NAMES = ("Energy loss", "Precession", "Restart", "Drift and diffusion", "Susceptibility",
         "Relaxation", "Edge canting", "Wall width", "Mobility")


def unit(x, axis=-1):
    x = np.asarray(x, dtype=np.float64)
    norm = np.linalg.norm(x, axis=axis, keepdims=True)
    if not np.isfinite(norm).all() or (norm < 1.e-12).any():
        raise ValueError("Every spin must be finite and have a nonzero direction")
    return x / norm


def result(gate, case, errors, limits, failure=""):
    if set(errors) != set(limits) or bool(errors) == bool(failure):
        raise ValueError("Expected errors and limits or a failed feature")
    errors = {k: float(v) for k, v in errors.items()}
    limits = {k: float(v) for k, v in limits.items()}
    if any(not math.isfinite(e) or e < 0 or not math.isfinite(limits[k]) or limits[k] <= 0
           for k, e in errors.items()):
        raise ValueError("Invalid error or tolerance")
    r = max((e / limits[k] for k, e in errors.items()), default=None)
    return dict(gate=int(gate), case=str(case), score=0. if r is None else 100. / (1. + r),
                passed=r is not None and r <= 1., errors=errors, limits=limits, failure=str(failure))


def checked(predict):
    """The adapter gets its own input, never a writable view of benchmark data."""
    def call(system, m0, params, time_ps, seed, samples=1):
        samples = int(samples)
        where = f"{system} at {float(time_ps):g} ps, seed={int(seed)}"
        try:
            state = np.array(m0, dtype=np.float64, order="C", copy=True)
            raw = predict(state, system=system, params=dict(params), time_ps=float(time_ps),
                          seed=int(seed), samples=samples)
            y = np.asarray(raw)
            expected = (samples, *m0.shape)
            if samples == 1 and y.shape == m0.shape:
                y = y[None]
            if y.shape != expected or y.dtype.kind not in "fiu":
                raise ValueError(f"expected real array {expected}, got {y.shape} {y.dtype}")
            y = unit(y, axis=1)
            return y[0] if samples == 1 else y
        except Exception as exc:
            raise ValueError(f"Adapter failed for {where}. {exc}") from exc
    return call


def summarize(rows, systems):
    summary = []
    for system in systems:
        for g in SYSTEMS[system]:
            subset = [r for r in rows if r["gate"] == g]
            if len(subset) != COUNTS[g-1] or len({r["case"] for r in subset}) != len(subset):
                raise ValueError(f"Incomplete or duplicate conditions for G{g}")
            summary.append(dict(gate=g, name=NAMES[g-1], system=system, count=len(subset),
                                score=math.fsum(r["score"] for r in subset)/len(subset),
                                passed=sum(r["passed"] for r in subset)))
    return summary
