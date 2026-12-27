"""Independent spins in a static applied field, with Gilbert damping.

This analytic baseline omits exchange, demagnetization, anisotropy and noise.
"""
import numpy as np


def predict(m0, *, system, params, time_ps, seed, samples):
    b = np.asarray(params["B_T"], dtype=float)
    magnitude = np.linalg.norm(b)
    m = m0 / np.linalg.norm(m0, axis=0)
    if magnitude > 0:
        axis = (b / magnitude)[:, None, None]
        a = params["alpha"]
        angle = params["gamma_rad_s_T"] * 1.e-12 * time_ps * magnitude / (1 + a*a)
        z = (m * axis).sum(axis=0)
        t = np.tanh(a * angle)
        perp = np.cos(angle) * (m - z * axis) + np.sin(angle) * np.cross(axis, m, axis=0)
        m = ((z + t) * axis + perp / np.cosh(a * angle)) / (1 + t * z)
    return np.broadcast_to(m, (samples, *m0.shape))
