"""Compare normalized fields with the same-grid 10 ns reference after timing."""
import math
from pathlib import Path

import numpy as np


_REFERENCE = Path(__file__).resolve().parent / "data" / "pulse.npz"
_SHAPE = (3, 32, 128)
_BLOCK = 32


def _validate(fields):
    if (not isinstance(fields, np.ndarray) or fields.ndim != 4
            or fields.shape[1:] != _SHAPE or len(fields) == 0):
        raise ValueError("Expected a nonempty array of shape (N, 3, 32, 128)")
    if fields.dtype.kind not in "fiu" or np.ma.isMaskedArray(fields):
        raise ValueError("Expected real numeric fields")


def _check_unit(block):
    if not np.isfinite(block).all():
        raise ValueError("All spin components must be finite")
    with np.errstate(over="ignore"):
        length2 = np.sum(block * block, axis=1)
    if np.max(np.abs(length2 - 1.)) > 3e-6:
        raise ValueError("Every spin must be a unit vector within 3e-6 in squared length")


def evaluate(fields):
    """Score N delivered directions without renormalizing them or changing the input.

    A zero mean x component has no sign and does not count as agreement.
    The error is sqrt(mean(sum((field - reference)**2, axis=1))) over all
    rows and grid cells. All reductions use float64.
    """
    _validate(fields)
    with np.load(_REFERENCE, allow_pickle=False) as data:
        target = data["end"]
    _validate(target[None])
    target = np.asarray(target, dtype=np.float64)
    _check_unit(target[None])
    ref_mx = float(target[0].mean())
    count = len(fields)
    agree = 0
    mx_sum = distance2 = 0.
    for start in range(0, count, _BLOCK):
        block = np.asarray(fields[start:start + _BLOCK], dtype=np.float64)
        _check_unit(block)
        mx = block[:, 0].mean(axis=(1, 2))
        agree += int(np.count_nonzero(mx * ref_mx > 0.))
        mx_sum += float(mx.sum())
        delta = block - target
        distance2 += float(np.square(delta).sum())
    return dict(error=math.sqrt(distance2 / (count * target[0].size)),
                agree=agree, mean_mx=mx_sum / count, count=count)
