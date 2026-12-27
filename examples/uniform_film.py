"""Uniform-film baseline. Integrate a single Gilbert spin with Nz=1.

Assume an infinite planar film. Neglect in-plane shape anisotropy, edges
and spatial texture. The average initial direction sets the single spin.
"""
import math
import numpy as np


def predict(m0, *, system, params, time_ps, seed, samples):
    if system != "film":
        raise ValueError("Use --system film")
    average = m0.mean(axis=(1, 2))
    x, y, z = (average / np.linalg.norm(average)).tolist()
    a = params["alpha"]
    bx, by, bz0 = params["B_T"]
    demag = 4e-7 * math.pi * params["Ms_A_m"]
    n = max(1, math.ceil(time_ps / 0.25))
    step = params["gamma_rad_s_T"] * time_ps * 1e-12 / (n * (1 + a*a))

    def delta(x, y, z):
        bz = bz0 - demag * z
        u, v, w = y*bz-z*by, z*bx-x*bz, x*by-y*bx
        return (-step*(u + a*(y*w-z*v)), -step*(v + a*(z*u-x*w)), -step*(w + a*(x*v-y*u)))

    for _ in range(n):
        # Projected explicit midpoint method
        dx, dy, dz = delta(x, y, z)
        dx, dy, dz = delta(x + dx/2, y + dy/2, z + dz/2)
        x, y, z = x + dx, y + dy, z + dz
        length = math.sqrt(x*x + y*y + z*z)
        x, y, z = x / length, y / length, z / length
    return np.broadcast_to(np.array([x, y, z])[:, None, None], (samples, *m0.shape))
