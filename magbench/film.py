"""MB9-v1 G1–G3. Open rectangular films at zero temperature."""

from pathlib import Path

import numpy as np

from .core import result, unit


_MU0 = 4e-7 * np.pi
_TIMES = (5.0, 50.0, 250.0, 500.0)


def _params(panel, i, alpha):
    # The reference fixes the Landau–Lifshitz coefficient. Adapters use Gilbert gamma.
    return dict(
        B_T=(float(panel["Bx_T"][i]), 0.0, 0.0),
        alpha=alpha,
        Ms_A_m=float(panel["Ms_A_m"][i]),
        A_J_m=float(panel["A_J_m"][i]),
        Ku_J_m3=0.0,
        anisotropy_axis=(0.0, 0.0, 1.0),
        D_J_m2=0.0,
        cell_m=tuple(panel["cell_m"][i].tolist()),
        periodic_y=False,
        shape_compensated=False,
        temperature_K=0.0,
        gamma_rad_s_T=(1.0 + alpha**2) * (2.21e5 / _MU0),
    )


def _demag(m, kernel):
    """Demagnetizing field divided by Ms, with zero padding in x and y."""
    shape = (64, 256)
    x, y, z = np.fft.rfft2(m, s=shape, axes=(-2, -1))
    xx, xy, yy, zz = kernel
    h = np.stack((xx * x + xy * y, xy * x + yy * y, zz * z))
    return np.fft.irfft2(h, s=shape, axes=(-2, -1))[:, :32, :128]


def _energy(m, params, kernel):
    """Exchange, magnetostatic and Zeeman energy divided by μ₀ Ms² V."""
    ms = params["Ms_A_m"]
    dx, dy, _ = params["cell_m"]
    bonds_x = np.square(np.diff(m, axis=2)).sum() / dx**2
    bonds_y = np.square(np.diff(m, axis=1)).sum() / dy**2
    exchange = params["A_J_m"] * (bonds_x + bonds_y) / (4096 * _MU0 * ms**2)
    demag = -0.5 * (m * _demag(m, kernel)).sum(axis=0).mean()
    zeeman = -np.dot(m.mean(axis=(1, 2)), params["B_T"]) / (_MU0 * ms)
    return float(zeeman + demag + exchange)


def _torque(m, params, kernel):
    """Signed initial torque divided by its spatial RMS magnitude."""
    ms = params["Ms_A_m"]
    dx, dy, _ = params["cell_m"]
    pad = np.pad(m, ((0, 0), (1, 1), (1, 1)), mode="edge")
    lap = (pad[:, 1:-1, :-2] + pad[:, 1:-1, 2:] - 2 * m) / dx**2
    lap += (pad[:, :-2, 1:-1] + pad[:, 2:, 1:-1] - 2 * m) / dy**2
    field = (_MU0 * ms) * _demag(m, kernel) + np.asarray(params["B_T"])[:, None, None]
    field += (2 * params["A_J_m"] / ms) * lap
    torque = -np.cross(m, field, axis=0)
    return torque / np.sqrt(np.square(torque).sum(axis=0).mean())


def _memory(m0, m):
    """1 − mean(m0 · m) for unit spins, avoiding cancellation near m0."""
    return 0.5 * np.square(m - m0).sum(axis=0).mean()


def _restart(case, predict, m0, first, target, stochastic):
    # Retain only two scalars per draw. Compute the observable before averaging.
    n = 1024 if stochastic else 1
    direct, split = np.empty((2, n))
    for k in range(n):
        end = first[3] if k == 0 else predict(m0, 500.0, 3 * k)
        direct[k] = _memory(m0, end)
        mid = predict(m0, 250.0, 3 * k + 1) if stochastic else first[2]
        split[k] = _memory(m0, predict(mid, 250.0, 3 * k + 2))
    q_mid, q_end, q_split = target
    errors = dict(
        mid=abs(_memory(m0, first[2]) - q_mid) / q_mid,
        direct=np.sqrt(np.mean((direct - q_end)**2)) / q_end,
        restarted=np.sqrt(np.mean((split - q_split)**2)) / q_split,
        closure=abs((direct.mean() - split.mean()) - (q_end - q_split)) / q_end,
    )
    return result(3, case, errors, dict.fromkeys(errors, 0.1))


def evaluate(call, stochastic=False):
    """Evaluate 24 materials at both initial tilt signs, returning 144 rows.

    A common seed couples first-draw times and damping settings. Direct, first
    half and second half in the restart ensemble use distinct random streams.
    """
    with np.load(Path(__file__).with_name("data") / "film.npz", allow_pickle=False) as data:
        panel = dict(data)
    rows = []
    for j in range(48):
        i, sign = j // 2, (1 if j % 2 else -1)
        case = f"C.{i + 1:02d}.p{sign:+d}"
        m0 = unit(panel["m0_positive"][i], axis=0)
        m0[2] *= sign
        params = _params(panel, i, float(panel["alpha"][i]))
        undamped = _params(panel, i, 0.0)
        kernel = panel["kernel"][panel["kernel_index"][i]]
        seed = 60_339_918 + 4096 * j

        def predict(state, ps, stream, settings=params):
            return call("film", state.copy(), settings.copy(), ps, seed + stream)

        damped = [predict(m0, t, 0) for t in _TIMES]
        e0 = _energy(m0, params, kernel)
        losses = -np.diff([e0] + [_energy(m, params, kernel) for m in damped])
        target = -np.diff(panel["energy"][j])
        rows.append(result(1, case, dict(
            loss_profile=np.abs(losses - target).sum() / target.sum(),
            rise=max(0.0, -losses.min()),
        ), dict(loss_profile=0.1, rise=0.001)))

        free = [predict(m0, t, 0, undamped) for t in _TIMES]
        torque = _torque(m0, params, kernel)
        projection = np.array([((m - m0) * torque).sum(axis=0).mean() for m in free[:2]])
        expected = panel["projection"][j]
        rows.append(result(2, case, dict(
            projection=np.linalg.norm(projection - expected) / np.linalg.norm(expected),
            drift=max(abs(_energy(m, params, kernel) - e0) for m in free),
        ), dict(projection=0.1, drift=0.001)))

        rows.append(_restart(case, predict, m0, damped, panel["memory"][j], stochastic))
    return rows
