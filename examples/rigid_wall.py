"""Local, low-field approximation for a straight wall in a perpendicular film.

Run with --system wall. At t=0 this adapter returns the supplied magnetization.
At every positive time it assumes a fully relaxed core and steady translation.
That jump skips transient dynamics. The model assumes an isolated wall well
below Walker breakdown and ignores nonlocal demagnetization, pinning and noise.

Wall and edge theory: https://doi.org/10.1103/PhysRevB.88.184422
Field-driven motion: https://doi.org/10.1209/0295-5075/100/57002
"""
import numpy as np


def predict(m0, *, system, params, time_ps, seed, samples):
    if system != "wall":
        raise ValueError("Use --system wall for the rigid-wall approximation")
    if time_ps == 0:
        return np.broadcast_to(m0, (samples, *m0.shape))

    # Estimate the initial wall position and the sign of its right domain.
    dx = params["cell_m"][0]
    x = (np.arange(m0.shape[-1]) + 0.5) * dx
    z = m0[2].mean(axis=0)
    crossings = np.flatnonzero(np.diff(np.signbit(z)))
    if len(crossings) != 1 or z[-1] == 0:
        raise ValueError("Expected one wall between opposite perpendicular domains")
    j = crossings[0]
    q0 = x[j] - dx * z[j] / (z[j + 1] - z[j])
    p = np.sign(z[-1])

    # Treat the demagnetizing field as a local shape anisotropy.
    a, d = params["A_J_m"], params["D_J_m2"]
    k = params["Ku_J_m3"] - 0.5 * (4e-7 * np.pi) * params["Ms_A_m"]**2
    if a <= 0 or k <= 0 or params["alpha"] <= 0:
        raise ValueError("Expected positive exchange, effective anisotropy and damping")
    width = np.sqrt(a / k)
    bz = params["B_T"][2]
    velocity = -p * params["gamma_rad_s_T"] * width * bz / params["alpha"]
    q = q0 + velocity * time_ps * 1e-12

    # Nonzero DMI selects a fully Néel core in this approximation. At D=0
    # take a Bloch core with the sign of the initial in-plane y component.
    u = (x - q) / width
    transverse = 1.0 / np.cosh(u)
    mz = p * np.tanh(u)
    if d:
        mx = p * np.sign(d) * transverse
        my = np.zeros_like(mx)
    else:
        mx = np.zeros_like(mz)
        my = np.copysign(transverse, m0[1, :, j:j + 2].mean())

    # Independent free edges in the zero-field approximation. At the left
    # edge 2 A theta' = -D, with theta measured from +z toward +x. The
    # half-line solution has tan(theta/2) decaying over one wall width.
    # Rotate the core profile about y by the sum of the two signed tilts.
    tilt = d * width / (2 * a)
    if abs(tilt) > 1:
        raise ValueError("DMI exceeds the local edge solution's domain")
    amplitude = np.tan(0.5 * np.arcsin(tilt))
    left = 2 * np.arctan(amplitude * np.exp(-x / width))
    angle = left - left[::-1]
    c, s = np.cos(angle), np.sin(angle)
    profile = np.stack((c * mx + s * mz, my, c * mz - s * mx))
    return np.broadcast_to(profile[:, None, :], (samples, *m0.shape))
