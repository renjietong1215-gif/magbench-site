"""Local timing of repeated 10 ns film predictions with a localized current pulse."""

from time import perf_counter_ns

import numpy as np

from . import generalization, pulse_accuracy


REPEATS = 1024
_SEED = 810251


def inputs():
    """Return the common initial field and the two constant sets of SI controls.

    Cell centres are measured from the film centre. Current flows where both
    |x - mask_x_m| and |y - mask_y_m| are strictly below mask_halfwidth_m.
    """
    _, film, _ = generalization.inputs()[48]
    # Each film has twelve drives. Keep the original float32 anchor before
    # the generalization task's additional direction normalization.
    with np.load(generalization._DATA, allow_pickle=False) as panel:
        m0 = panel["m0"][48 // 12]
    on = dict(film, B_T=(0., 0., 0.), temperature_K=0.,
              J_A_m2=1.5e12, fixed_py=-1., polarization=0.62,
              mask_x_m=64e-9, mask_y_m=0., mask_halfwidth_m=64e-9)
    off = dict(on, J_A_m2=0.)
    return m0, on, off


def evaluate(call):
    """Time 1,024 two-leg requests with a checked adapter after one warm-up.

    Each repeat starts at the original field. The checked adapter normalizes
    every spin before the direction is delivered in float32. Only the first
    endpoint of the same repeat is passed to the second leg.
    """
    m0, on, off = inputs()

    def run(i):
        mid = call("film", m0, on, 500., REPEATS * _SEED + i)
        return call("film", mid.astype(np.float32), off, 9500., REPEATS * (_SEED + 1) + i)

    endpoints = np.empty((REPEATS, *m0.shape), dtype=np.float32)
    endpoints[0] = run(0)
    start = perf_counter_ns()
    for i in range(REPEATS):
        endpoints[i] = run(i)
    seconds = (perf_counter_ns() - start) * 1e-9
    metrics = pulse_accuracy.evaluate(endpoints)
    metrics.pop("count")
    return dict(seconds=seconds, fields_per_s=REPEATS / seconds, **metrics)
