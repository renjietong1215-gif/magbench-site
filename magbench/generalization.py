"""Endpoint errors and paired responses to changes in a 0 K film at 500 ps."""

from pathlib import Path

import numpy as np

from .core import unit
from .film import _params


AXES = ("base", "drive", "Ms", "damping", "width", "thickness", "wall", "joint")
_DATA = Path(__file__).with_name("data") / "generalization.npz"


def inputs(axis="base"):
    """Return 96 (initial field, SI parameters, seed) tuples for one setting."""
    i = AXES.index(axis)
    with np.load(_DATA, allow_pickle=False) as data:
        keys = ("Bx_T", "By_T", "alpha", "Ms_A_m", "A_J_m", "cell_m")
        panel = {key: data[key][i] for key in keys}
        starts = data["m0"]
        if axis == "wall":
            starts = np.broadcast_to(data["wall"][:, None, :], starts.shape)
    states = unit(starts, axis=1)
    requests = []
    for j in range(96):
        p = _params(panel, j, float(panel["alpha"][j]))
        p["B_T"] = (p["B_T"][0], float(panel["By_T"][j]), 0.0)
        # Reuse each draw across all eight settings of the same request.
        requests.append((states[j // 12].copy(), p, 128 * 810251 + j))
    return requests


def _reference(i):
    """Decode the RK4 terminal field for one setting without quantization."""
    with np.load(_DATA, allow_pickle=False) as data:
        planes = data[f"target_{i}"]
    if planes.shape != (4, 96, 3, 32, 128) or planes.dtype != np.uint8:
        raise ValueError("Unexpected reference array")
    # Lossless storage separates the four bytes of each float32 word and
    # takes second differences of the unsigned words along x and y.
    packed = np.ascontiguousarray(np.moveaxis(planes, 0, -1))
    bits = packed.view("<u4")[..., 0]
    for _ in range(2):
        for axis in (-2, -1):
            np.cumsum(bits, axis=axis, dtype=np.uint32, out=bits)
    return unit(bits.view("<f4"), axis=1)


def base_reference():
    """Unit directions for the 96 baseline predictions at 500 ps."""
    return _reference(0)


def rms(fields):
    """Root mean squared vector length over all requests and cells."""
    return float(np.sqrt(np.square(np.asarray(fields, dtype=float)).sum(axis=-3).mean()))


def evaluate(call):
    """Return pooled endpoint error E and percentage response score R."""
    metrics = {}
    for i, axis in enumerate(AXES):
        # The output convention is unit normalization followed by float32
        # delivery. Accumulate all field differences in float64.
        output = np.empty((96, 3, 32, 128), dtype=np.float32)
        for j, (m0, params, seed) in enumerate(inputs(axis)):
            output[j] = call("film", m0, params, 500.0, seed)
        predicted = output.astype(np.float64)
        target = _reference(i)
        metrics[f"{axis}_E"] = rms(predicted - target)
        if i == 0:
            base_prediction, base_target = predicted, target
            continue
        response = target - base_target
        scale = rms(response)
        if scale <= 0:
            raise ValueError(f"Unresolved reference response for {axis}")
        residual = predicted - base_prediction - response
        metrics[f"{axis}_R"] = 100 * (1 - rms(residual) / scale)
    return metrics
