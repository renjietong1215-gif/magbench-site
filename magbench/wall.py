"""MB9-v1 G7–G9. Straight walls with periodic y and interfacial DMI."""

from pathlib import Path

import numpy as np

from .core import result, unit


_X_NM = 2.0 * np.arange(128) - 127.0


def _initial(p):
    """Bloch profile with 10 nm width, copied across the 32 periodic rows."""
    u = _X_NM / 10.0
    line = np.stack((np.zeros_like(u), 1.0 / np.cosh(u), p * np.tanh(u)))
    return np.repeat(line[:, None, :], 32, axis=1)


def _params(k, d, bz):
    ms = 580_000.0
    return dict(
        B_T=(0.0, 0.0, bz),
        alpha=0.4,
        Ms_A_m=ms,
        A_J_m=15e-12,
        Ku_J_m3=1e3 * k + 0.5 * (4e-7 * np.pi) * ms**2,
        anisotropy_axis=(0.0, 0.0, 1.0),
        D_J_m2=1e-3 * d,
        cell_m=(2e-9, 2e-9, 1e-9),
        periodic_y=True,
        shape_compensated=False,
        temperature_K=0.0,
        gamma_rad_s_T=1.7595e11,
    )


def _centre(z, p):
    """Find a single zero crossing between domains of the required polarity."""
    if p * z[0] >= -0.75 or p * z[-1] <= 0.75:
        return None, "end polarity or contrast"
    crossings = np.flatnonzero(np.diff(np.signbit(z)))
    if len(crossings) != 1:
        return None, "nonunique or missing centre"
    j = crossings[0]
    return _X_NM[j] - 2 * z[j] / (z[j + 1] - z[j]), ""


def _edge_score(case, line, target):
    # The edge signs can be resolved independently of the core fit.
    z = line[[0, -1], 2]
    if np.min(np.abs(z)) <= 1e-12:
        return result(7, case, {}, {}, "undefined edge sign")
    edges = 1.5 * line[[0, -1], 0] - 0.5 * line[[1, -2], 0]
    signed = edges * np.sign(z) * (1.0, -1.0)
    return result(7, case, {"edge": float(np.max(np.abs(signed - target)))}, {"edge": 0.02})


def _width_score(case, z, p, target):
    centre, failure = _centre(z, p)
    if failure:
        return result(8, case, {}, {}, failure)
    x = _X_NM - centre
    core = (np.abs(z) < 0.88) & (np.abs(x) < 32.0)
    if core.sum() >= 5:
        slope = np.polyfit(x[core], np.arctanh(p * z[core]), 1)[0]
        if slope > 0:
            error = abs((1.0 / slope) / target - 1.0)
            return result(8, case, {"width": float(error)}, {"width": 0.1})
    return result(8, case, {}, {}, "fit unresolved")


def _motion_score(case, lines, p, target):
    displacements = []
    for bz in (0.003, -0.003):
        positions = []
        for t in (500.0, 1000.0):
            centre, failure = _centre(lines[bz, t][:, 2], p)
            if failure:
                return result(9, case, {}, {}, failure)
            positions.append(centre)
        displacements.append(positions[1] - positions[0])
    # nm/ns equals m/s. The field separation is 6 mT and the interval is 0.5 ns.
    mu = -p * (displacements[0] - displacements[1]) / (0.006 * 0.5)
    return result(9, case, {"mobility": float(abs(mu / target - 1.0))}, {"mobility": 0.1})


def evaluate(call, stochastic=False):
    """Score one draw per query, coupling field and time within each condition.

    The panel lists effective anisotropy (kJ/m³), DMI (mJ/m²) and polarity.
    Only the first 24 conditions have nonzero DMI and edge/mobility targets.
    The final six are zero-DMI width controls.
    """
    with np.load(Path(__file__).with_name("data") / "wall.npz", allow_pickle=False) as panel:
        conditions = panel["conditions"].tolist()
        widths, edges, mobility = panel["width_nm"], panel["edges"], panel["mobility_m_s_T"]

    rows = []
    for i, (k, d, p) in enumerate(conditions):
        case = f"B.{k:g}.D{d:+.2f}.p{int(p):+d}"
        m0 = _initial(p)
        seed = 60_324_419 + i
        lines = {}
        for bz in ((0.0, -0.003, 0.003) if d else (0.0,)):
            for t in (500.0, 1000.0):
                field = call("wall", m0.copy(), _params(k, d, bz), t, seed)
                # call has normalized each cell. Normalize again after averaging y.
                lines[bz, t] = unit(field.mean(axis=1, dtype=np.float64).T)
        end = lines[0.0, 1000.0]
        if d:
            rows.append(_edge_score(case, end, edges[i]))
            rows.append(_motion_score(case, lines, p, mobility[i]))
        rows.append(_width_score(case, end[:, 2], p, widths[i]))
    return rows
