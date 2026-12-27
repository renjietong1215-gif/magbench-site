"""Compare single-spin endpoint distributions at fixed physical inputs."""

from pathlib import Path

import numpy as np

from . import spin


_BUDGETS = (1, 4, 8, 1024)


def _reference():
    """Empirical RK4 directions in radians, sorted by polar angle per request."""
    with np.load(Path(__file__).with_name("data") / "thermal.npz", allow_pickle=False) as data:
        angles = data["angles_rad"]
    if angles.shape != (33, spin.K, 2) or not np.isfinite(angles).all():
        raise ValueError("Invalid thermal reference distribution")
    theta, phi = angles.transpose(2, 0, 1)
    r = np.sin(theta)
    return np.stack((r * np.cos(phi), r * np.sin(phi), np.cos(theta)), axis=-1)


def _chord(x, y=None):
    """Mean Euclidean chord length. Within one sample, exclude self-pairs."""
    within = y is None
    if within:
        y = x
    a, b = np.ascontiguousarray(x.T), np.ascontiguousarray(y.T)
    total = 0.0
    # Direct differences preserve precision for nearly identical directions.
    for start in range(0, len(x), 64):
        block = a[:, start:start + 64, None]
        sq = (block[0] - b[0]) ** 2
        sq += (block[1] - b[1]) ** 2
        sq += (block[2] - b[2]) ** 2
        total += np.sqrt(sq, out=sq).sum()
    # Distances on the diagonal are exactly zero.
    return total / (len(x) * (len(y) - int(within)))


def _longitudinal(x, y):
    """Integrate CDF differences over the union of the two sets of jumps."""
    grid = np.unique(np.concatenate(([-1.0, 1.0], x, y)))
    width = np.diff(grid)
    p = np.searchsorted(np.sort(x), grid[:-1], side="right") / len(x)
    q = np.searchsorted(np.sort(y), grid[:-1], side="right") / len(y)
    discrepancy = (p - q) ** 2
    vx = p * (1 - p) / (len(x) - 1)
    vy = q * (1 - q) / (len(y) - 1)
    # The unbiased integral can be slightly negative at finite sample size.
    integral = width @ (discrepancy - vx - vy)
    # For the budget curve, fix the empirical target and average over all
    # size-k subsets without replacement and uniform thresholds on [-1, 1].
    mse = [0.5 * (width @ (discrepancy + (len(x) - k) / k * vx)) for k in _BUDGETS]
    return integral, mse


def evaluate_with_spin(call):
    """Measure both the spin checks and distribution metrics on the same draws."""
    target = _reference()
    rows = []

    def observe(*args, **kwargs):
        prediction = call(*args, **kwargs)
        x = prediction[:, :, 0, 0]
        y = target[len(rows)]
        cross, within = _chord(x, y), _chord(x)
        energy = 2 * cross - within - _chord(y)
        integral, mse = _longitudinal(x[:, 2], y[:, 2])
        rows.append((cross, within, energy, integral, *mse))
        return prediction

    physics_rows = spin.evaluate(observe)
    if len(rows) != len(target):
        raise ValueError("Incomplete thermal panel")
    c, wx, energy, integral, *risks = np.mean(rows, axis=0).tolist()
    report = dict(C=c, WX=wx, energy_x1000=1000 * energy, Iz_x1000=1000 * integral)
    for k, risk in zip(_BUDGETS, risks):
        report[f"K{k}_pp"] = 100 * risk**0.5
    return physics_rows, report


def evaluate(call):
    """Run the same 33 independent requests as the spin checks, equally weighted."""
    return evaluate_with_spin(call)[1]
