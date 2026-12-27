"""Signed texture response and axial reflection of rectangular films at 500 ps."""

from pathlib import Path

import numpy as np

from .core import unit
from .film import _energy, _params


_DATA = Path(__file__).with_name("data")
_EPS = 1e-6


def _reflect(field):
    """Reflect positions across x = 0 and transform spins as axial vectors."""
    other = field[..., ::-1].copy()
    other[..., 1:, :, :] *= -1
    return other


def _rms(field):
    """Root mean square of the vector norm over sites, one result per field."""
    return np.sqrt(np.square(field).sum(axis=-3).mean(axis=(-2, -1)))


def _ordering(predicted, gap, fine_gap):
    """Count orders only where two time steps and both orientations agree."""
    stable = (np.sign(gap) == np.sign(fine_gap)) & (
        np.abs(gap) > np.maximum(_EPS, 2 * np.abs(gap - fine_gap))
    )
    eligible = stable.all(axis=-1) & (np.sign(gap[..., 0]) == np.sign(gap[..., 1]))
    total = int(eligible.sum())
    if total != 304:
        raise ValueError("Unexpected number of stable reference pairs")
    usable = eligible & (np.abs(predicted) > _EPS).all(axis=-1)
    correct = (np.sign(predicted[usable]) == np.sign(gap[usable])).sum(axis=-1)
    neither, one, both = map(int, np.bincount(correct, minlength=3))
    n = len(correct)
    return dict(
        resolved=n, both=both, one=one, neither=neither, unresolved=total - n,
        dual_accuracy=both / n if n else None,
        mean_accuracy=(2 * both + one) / (2 * n) if n else None,
        coverage=n / total,
    )


def evaluate(call):
    """Test 24 materials at 13 transverse fields, two orientations and two tilts.

    One seed couples the four calls for each material and transverse field.
    Energies use the same exchange, demagnetization and Zeeman terms as G1.
    """
    with np.load(_DATA / "film.npz", allow_pickle=False) as src:
        panel = dict(src)
    with np.load(_DATA / "texture.npz", allow_pickle=False) as src:
        gap, fine_gap, kernels = src["gap"], src["fine_gap"], src["kernel"]
        # The signed differences are stored at a spacing of 2⁻⁴⁴. Retain even
        # the small numerical deviations of the separately integrated mirror.
        delta = src["delta_q44"]
        reflected = delta.copy()
        index, residual = src["reflected_correction"].T
        reflected.flat[index] += residual

    predicted = np.empty_like(gap)
    errors, amplitudes, baseline, mirror = [], [], [], []
    for i in range(24):
        params = _params(panel, i, float(panel["alpha"][i]))
        bx = params["B_T"][0]
        kernel = kernels[panel["kernel_index"][i]]
        plus = unit(panel["m0_positive"][i], axis=0)
        minus = plus.copy()
        minus[2] *= -1
        initial = np.stack((minus, plus))
        starts = (initial, _reflect(initial))
        for j, by in enumerate(range(-6, 7)):
            seed = 741_294 + 13 * i + j
            truth = (delta[i, j] / 2**44, _reflect(reflected[i, j]) / 2**44)
            pair = []
            for o, start in enumerate(starts):
                p = dict(params, B_T=(bx, (1 - 2 * o) * by * 1e-3, 0.0))
                end = np.stack([call("film", x, p, 500.0, seed) for x in start])
                pair.append(end)
                response = end[1] - end[0]
                errors.append(_rms(response - truth[o]))
                amplitudes.append(_rms(response))
                baseline.append(_rms(truth[o]))
                predicted[i, j, o] = _energy(end[1], p, kernel) - _energy(end[0], p, kernel)
            mirror.append(_rms(pair[0] - _reflect(pair[1])))

    return dict(
        mean_error=float(np.mean(errors)),
        excess=float(np.mean(np.subtract(errors, baseline))),
        zero_response=float(np.mean(baseline)),
        amplitude=float(np.mean(amplitudes)),
        mirror=float(np.mean(mirror)),
        **_ordering(predicted, gap, fine_gap),
    )
