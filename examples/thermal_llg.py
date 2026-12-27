"""Stochastic Landau–Lifshitz–Gilbert integration for a single thermal spin.

Run with --system spin. This finite-step Heun solver assumes a fixed applied
field and a shape-compensated uniaxial spin. Each draw has its own noise path.
"""

import math

import numpy as np


def _unit(m):
    return m / np.sqrt((m * m).sum(axis=0))


def predict(m0, *, system, params, time_ps, seed, samples):
    if system != "spin" or not params["shape_compensated"]:
        raise ValueError("Run this single-spin example with --system spin")

    rng = np.random.default_rng(seed)
    m = _unit(np.broadcast_to(m0.reshape(3, 1), (3, samples)))
    alpha = params["alpha"]
    gamma = params["gamma_rad_s_T"]
    axis = np.asarray(params["anisotropy_axis"])[:, None]
    anisotropy = 2 * params["Ku_J_m3"] / params["Ms_A_m"]
    steps = max(4, math.ceil(time_ps / 0.1))  # at most 0.1 ps per step
    dt = time_ps * 1e-12 / steps
    applied = dt * np.asarray(params["B_T"])[:, None]
    # Standard deviation of each component of the integrated thermal field (T s).
    noise = math.sqrt(2 * alpha * 1.380649e-23 * params["temperature_K"] * dt
                      / (gamma * params["moment_J_T"]))

    def increment(u, field):
        b = field + (dt * anisotropy) * axis * (axis * u).sum(axis=0)
        # On the unit sphere, -u x (u x b) = b - (u . b) u.
        damping = b - (b * u).sum(axis=0) * u
        return gamma / (1 + alpha**2) * (np.cross(b, u, axis=0) + alpha * damping)

    for _ in range(steps):
        # Stratonovich Heun reuses one Wiener increment in both stages.
        field = applied + noise * rng.standard_normal(m.shape)
        first = increment(m, field)
        trial = _unit(m + first)
        m = _unit(m + 0.5 * (first + increment(trial, field)))
    return m.T[:, :, None, None]
