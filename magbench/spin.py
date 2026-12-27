"""Thermal macrospin. All three tests use independent endpoint ensembles."""

import math

import numpy as np

from .core import result


K = 1024
KB = 1.380649e-23  # J/K
MS = 580_000.0  # A/m
MOMENT = MS * 4e-27  # J/T
GAMMA = 0.17595  # rad / (ps T)


def _params(temperature, alpha, bx, bz, anisotropy=0.0):
    # Effective easy-axis field is anisotropy * m_z along z, in tesla.
    return dict(
        temperature_K=float(temperature), alpha=alpha, B_T=(float(bx), 0.0, float(bz)),
        gamma_rad_s_T=GAMMA * 1e12, Ms_A_m=MS, moment_J_T=MOMENT,
        A_J_m=0.0, Ku_J_m3=0.5 * MS * anisotropy, anisotropy_axis=(0.0, 0.0, 1.0),
        D_J_m2=0.0,
        cell_m=(2e-9, 2e-9, 1e-9), periodic_y=False, shape_compensated=True,
    )


def _transport(draw):
    """G4. Pool short-time displacement on the tangent plane at +y."""
    times = np.array([0.025, 0.05, 0.1])
    controls = []
    for temperature, alpha, phi in (
        (65, 0.15, 0.15), (90, 0.22, 1.30), (120, 0.18, 2.34),
        (145, 0.25, 3.45), (180, 0.29, 4.50), (220, 0.34, 5.60),
    ):
        field = math.sqrt(4 * alpha * KB * temperature / (MOMENT * GAMMA))
        controls.append(_params(temperature, alpha, field * math.sin(phi), field * math.cos(phi)))
    samples = np.array([[draw([0, 1, 0], p, t) for p in controls] for t in times])
    for i, p in enumerate(controls):
        temp, alpha = p["temperature_K"], p["alpha"]
        bx, _, bz = p["B_T"]
        gamma = GAMMA / (1 + alpha**2)
        drift = gamma * np.array([-bz + alpha * bx, bx + alpha * bz])
        diffusion = gamma * alpha * KB * temp / MOMENT
        xz = samples[:, i][:, :, [0, 2]]
        # Velocity weights are proportional to time. Diffusivities have equal weight.
        v = xz.mean(axis=1).sum(axis=0) / times.sum()
        d = np.mean(xz.var(axis=1, ddof=1).sum(axis=1) / (4 * times))
        errors = dict(drift=np.linalg.norm(v - drift) / np.linalg.norm(drift),
                      diffusion=abs(d / diffusion - 1))
        yield result(4, f"A.{temp:g}K.a{alpha:g}", errors, dict(drift=0.2, diffusion=0.1))


def _susceptibility(draw):
    """G5. The finite-field correction uses the exact Langevin slope."""
    b = 0.2
    fields = [_params(150, 0.3, 0, x * KB * 150 / MOMENT) for x in (-b, 0, b)]
    z = np.array([draw([1, 0, 0], p, 250.0)[:, 2] for p in fields])
    means = z.mean(axis=1)
    v = z[1].var(ddof=1)
    slope = (means[2] - means[0]) / (2 * b)
    target = (1 / np.tanh(b) - 1 / b) / b
    variance = 1 / 3
    # Exact standard errors for the unbiased zero-field variance and field slope.
    sv = np.sqrt((1 / 5 - (K - 3) / (K - 1) * variance**2) / K)
    ss = np.sqrt(2 * (1 / b**2 - 1 / np.sinh(b)**2) / K) / (2 * b)
    errors = dict(zero_mean=abs(means[1]), variance=abs(v - variance),
                  susceptibility=abs(slope - target),
                  fluctuation_response=abs((slope - v) - (target - variance)))
    limits = dict(zero_mean=3 * np.sqrt(variance / K), variance=3 * sv,
                  susceptibility=3 * ss, fluctuation_response=3 * np.hypot(sv, ss))
    return result(5, "A.150K.a0.3", errors, limits)


def _brown_moments(sigma, time_ps):
    """G6 target. E[z] and E[z²] from the +z pole, Legendre orders 0 to 48.

    Brown's axial generator divided by D acts on P_n as
    -n(n+1)P_n + 2 sigma n z (P_{n-1} - z P_n).
    """
    n = np.arange(49)
    drift = 2 * sigma * n * (n + 1) / (2 * n + 1)
    diagonal = -n * (n + 1) + drift * (n / (2 * n - 1) - (n + 1) / (2 * n + 3))
    lower = drift * (n - 1) / (2 * n - 1)
    upper = -drift * (n + 2) / (2 * n + 3)
    generator = np.diag(diagonal) + np.diag(lower[2:], -2) + np.diag(upper[:-2], 2)
    diffusion = GAMMA * 0.5 / (1 + 0.5**2) * 0.7 / sigma
    # Scale to infinity norm <= 1/4, evaluate exp, then square back.
    matrix = generator * (diffusion * time_ps)
    steps = max(0, math.ceil(math.log2(4 * np.linalg.norm(matrix, np.inf))))
    matrix /= 2**steps
    exponential = term = np.eye(len(n))
    for k in range(1, 18):
        term = term @ matrix / k
        exponential = exponential + term
    for _ in range(steps):
        exponential = exponential @ exponential
    moments = exponential @ np.ones(len(n))  # P_n(+1) = 1
    return moments[1], (2 * moments[2] + 1) / 3


def _relaxation(draw):
    for t in (500, 1000):
        for sigma in (6, 7, 8):
            p = _params(0.7 * MOMENT / (KB * sigma), 0.5, 0, 0, anisotropy=1.4)
            mean, second = _brown_moments(sigma, t)
            limit = 3 * np.sqrt((second - mean**2) / K)
            positive = draw([0, 0, 1], p, t)[:, 2].mean()
            negative = draw([0, 0, -1], p, t)[:, 2].mean()
            errors = dict(positive=abs(positive - mean), negative=abs(-negative - mean))
            yield result(6, f"A.s{sigma}.{t}ps", errors, dict(positive=limit, negative=limit))


def evaluate(call, stochastic=False):
    """Evaluate 13 conditions. Thermal sampling is fixed at K for every model."""
    seeds = iter(range(40_000, 40_033))

    def draw(direction, params, t):
        m0 = np.array(direction, dtype=float).reshape(3, 1, 1)
        y = call("spin", m0, params.copy(), float(t), next(seeds), samples=K)
        return y[:, :, 0, 0]

    return [*_transport(draw), _susceptibility(draw), *_relaxation(draw)]
