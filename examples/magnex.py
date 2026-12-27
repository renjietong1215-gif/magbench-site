"""MagBench adaptation of the MagneX demagnetizing-field approach.

Method reference: https://doi.org/10.1109/TMAG.2026.3752386
This portable PyTorch implementation uses the MagBench system-specific
weights. It integrates projected RK4 steps with one thermal draw per step.
Unlike a direct endpoint model, the computational cost grows with time.
"""

from functools import lru_cache
import math
import os
from pathlib import Path

import torch
from torch import nn
from torch.nn import functional as F


_MU0 = 4e-7 * math.pi


def current_map(x, params, shape=None):
    """Signed current in units of 1.5e12 A/m², sampled at grid cell centres."""
    h, w = x.shape[-2:] if shape is None else shape
    current = params.get("J_A_m2", 0.)
    if not current:
        return x.new_zeros((h, w))
    dx, dy, _ = params["cell_m"]
    half_width = params["mask_halfwidth_m"]
    cols = (torch.arange(w, dtype=x.dtype, device=x.device) + 0.5 - w/2) * dx
    rows = (torch.arange(h, dtype=x.dtype, device=x.device) + 0.5 - h/2) * dy
    ix = (cols - params["mask_x_m"]).abs() < half_width
    iy = (rows - params["mask_y_m"]).abs() < half_width
    return (-params["fixed_py"] * x.new_tensor(current) / 1.5e12) * (iy[:, None] & ix)


def _spin_transfer(u, alpha):
    """Damping-like y-polarized torque with the Gilbert correction."""
    x, y, z = u.unbind(dim=1)
    return torch.stack((y * x + alpha * z, -(x * x + z * z), y * z - alpha * x), dim=1)


def _drive(m, p):
    """Convert the signed current density to a local torque coefficient in tesla."""
    polarization, dz, ms = m.new_tensor([p["polarization"], p["cell_m"][2], p["Ms_A_m"]])
    gain = 1.5e12 * (1.054571817e-34 / 1.602176634e-19) * polarization / (2 * dz * ms)
    return current_map(m, p) * gain


class _Operator(nn.Module):
    def __init__(self):
        super().__init__()
        self.filter = nn.Parameter(torch.empty(288, 32, 32, 2))
        self.local = nn.Conv2d(32, 32, 1)

    def forward(self, x):
        b, c, h, w = x.shape
        spectrum = torch.fft.rfft2(x, norm="ortho")
        band = torch.cat((spectrum[:, :, :12, :12], spectrum[:, :, -12:, :12]), dim=2)
        weights = torch.view_as_complex(self.filter)
        values = torch.bmm(band.flatten(2).permute(2, 0, 1).contiguous(), weights)
        values = values.permute(1, 2, 0).reshape(b, c, 24, 12)
        out = torch.zeros_like(spectrum)
        out[:, :, :12, :12] = values[:, :, :12]
        out[:, :, -12:, :12] = values[:, :, 12:]
        # Enforce the conjugate relation across the complete signed y axis,
        # including modes whose opposite partner was outside the learned band.
        for k in (0, w // 2):
            column = out[..., k]
            out[..., k] = (column + column.flip(-1).roll(1, -1).conj()) * 0.5
        return torch.fft.irfft2(out, s=(h, w), norm="ortho") + self.local(x)


class _Demag(nn.Module):
    def __init__(self):
        super().__init__()
        self.lift = nn.Conv2d(12, 32, 1)
        self.ops = nn.ModuleList(_Operator() for _ in range(4))
        self.project = nn.Conv2d(32, 3, 1)

    def forward(self, state, geometry):
        hidden = self.lift(torch.cat((state, geometry), dim=1))
        for i, layer in enumerate(self.ops):
            hidden = layer(hidden)
            if i < 3:
                hidden = F.gelu(hidden)
        return self.project(hidden)


@lru_cache(maxsize=3)
def _load(path, device):
    if not path.is_file():
        raise FileNotFoundError(f"Missing {path.name}. Set MAGBENCH_WEIGHTS to its directory.")
    state = torch.load(path, map_location="cpu", weights_only=True)
    # The system-specific model uses SI geometry channels directly.
    unused = {"net.xmean", "net.xstd", "net.ymean", "net.ystd"}
    weights = {k.removeprefix("net."): v for k, v in state.items() if k not in unused}
    with torch.random.fork_rng(devices=[]):
        net = _Demag()
    net.load_state_dict(weights, strict=True)
    return net.to(device).eval()


def _geometry(m, p):
    h, w = m.shape[-2:]
    single = (h, w) == (1, 1)
    size = (32, 32) if single else (h, w)
    coords = [((torch.arange(n, device=m.device, dtype=m.dtype) + 0.5 - n / 2) * 2 / n)
              for n in size]
    yy, xx = torch.meshgrid(*coords, indexing="ij")
    props = m.new_tensor([*p["cell_m"], h, w, p["periodic_y"], single])
    props /= m.new_tensor([4e-9, 4e-9, 4e-9, 256, 256, 1, 1])
    return torch.cat((torch.stack((xx, yy)), props[:, None, None].expand(-1, *size)))


def _single_cell(net, geom, p):
    """Infer the diagonal field map at the six signed Cartesian directions."""
    if any(abs(a - b) > 1e-15 for a, b in zip(p["cell_m"], (2e-9, 2e-9, 1e-9))):
        raise ValueError("This single-spin checkpoint assumes a 2 × 2 × 1 nm cell")
    eye = torch.eye(3, dtype=geom.dtype, device=geom.device)
    spins = torch.cat((eye, -eye))[:, :, None, None].expand(6, 3, 32, 32)
    field = net(spins, geom.expand(6, -1, -1, -1)).mean(dim=(-2, -1))
    d = (field[:3] - field[3:]).diagonal() * 0.5
    plane = d[:2].mean()
    learned = torch.stack((plane, plane, d[2]))
    if p["shape_compensated"]:
        # Volume-averaged rectangular-prism field per Ms for a 2:2:1 cell.
        learned -= d.new_tensor([-0.2520389810127375, -0.2520389810127375, -0.495922037974525])
    return learned


def _integrate(net, m, p, time_ps, rng):
    """Hold the nonlocal field between refreshes. Update local terms at every stage."""
    single = m.shape[-2:] == (1, 1)
    wall = bool(p["periodic_y"])
    max_step = (0.025 if time_ps <= 250.001 else 0.1) if single else (0.08 if wall else 0.125)
    count = max(1, math.ceil(time_ps / max_step - 1e-5))
    dt_ps = time_ps / count
    dt = dt_ps * 1e-12
    refresh = 256 if single else max(1, round(1 / dt_ps))
    geom = _geometry(m, p)
    ms, alpha, gamma = p["Ms_A_m"], p["alpha"], p["gamma_rad_s_T"]
    exchange, dmi = p["A_J_m"], p["D_J_m2"]
    dx, dy, dz = p["cell_m"]
    cx, cy = (2 * exchange / ms / d**2 for d in (dx, dy))
    prefactor = -gamma * dt / (1 + alpha**2)
    scale = _MU0 * ms
    applied = m.new_tensor(p["B_T"])[None, :, None, None]
    diagonal = scale * _single_cell(net, geom, p) if single else m.new_tensor([0, 0, -scale])
    diagonal[2] += 2 * p["Ku_J_m3"] / ms
    diagonal = diagonal[None, :, None, None]
    sigma = math.sqrt(2 * alpha * 1.380649e-23 * p["temperature_K"] /
                      (ms * dx * dy * dz * gamma * dt))
    drive = None
    if p.get("J_A_m2", 0.):
        if single or wall:
            raise ValueError("A localized current requires an open film")
        drive = _drive(m, p)
    if wall:
        # This panel is uniform along its periodic axis. Its y differences vanish.
        if (m - m[:, :, :1]).abs().max() >= 1e-6:
            raise ValueError("The wall adapter requires a y-invariant initial state")
        m = m[:, :, :1].contiguous()
        boundary = dx * dmi / (2 * exchange)
        chiral = dmi / ms / dx

    def step(u, external):
        field = external + diagonal * u
        if wall:
            left, right = u[..., :1].clone(), u[..., -1:].clone()
            left[:, 0] += boundary * u[:, 2, :, :1]
            left[:, 2] -= boundary * u[:, 0, :, :1]
            right[:, 0] -= boundary * u[:, 2, :, -1:]
            right[:, 2] += boundary * u[:, 0, :, -1:]
            padded = torch.cat((left, u, right), dim=-1)
            a, b = padded[..., :-2], padded[..., 2:]
            field += cx * (a + b - 2 * u)
            field[:, 0] += chiral * (b[:, 2] - a[:, 2])
            field[:, 2] -= chiral * (b[:, 0] - a[:, 0])
        elif not single:
            pad = F.pad(u, (1, 1, 1, 1), mode="replicate")
            field += cx * (pad[:, :, 1:-1, 2:] + pad[:, :, 1:-1, :-2] - 2 * u)
            field += cy * (pad[:, :, 2:, 1:-1] + pad[:, :, :-2, 1:-1] - 2 * u)
        torque = torch.linalg.cross(u, field, dim=1)
        rhs = torque + alpha * torch.linalg.cross(u, torque, dim=1)
        if drive is not None:
            rhs = rhs - drive * _spin_transfer(u, alpha)
        return prefactor * rhs

    for start in range(0, count, refresh):
        length = min(refresh, count - start)
        fixed = applied
        if not single:
            state = m.expand(-1, -1, *geom.shape[-2:])
            residual = net(state, geom.expand(len(m), -1, -1, -1)) * 0.12
            if wall:
                residual = residual.mean(dim=2, keepdim=True)
            fixed = applied + scale * residual
        if sigma:
            noise = sigma * torch.randn((length, *m.shape), generator=rng,
                                        device=m.device, dtype=m.dtype)
        for j in range(length):
            field = fixed + noise[j] if sigma else fixed
            k1 = step(m, field)
            k2 = step(F.normalize(m + 0.5 * k1, dim=1), field)
            k3 = step(F.normalize(m + 0.5 * k2, dim=1), field)
            k4 = step(F.normalize(m + k3, dim=1), field)
            m = F.normalize(m + (k1 + 2 * k2 + 2 * k3 + k4) / 6, dim=1)
    return m.expand(-1, -1, 32, -1) if wall else m


@torch.inference_mode()
def predict(m0, *, system, params, time_ps, seed, samples):
    """Forecast a spin ensemble, straight wall or open rectangular film."""
    if system not in ("spin", "film", "wall"):
        raise ValueError("Choose film, spin or wall")
    directory = Path(os.environ.get("MAGBENCH_WEIGHTS", "weights")).expanduser().resolve()
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    net = _load(directory / f"magnex-{system}.pt", device)
    rng = torch.Generator(device=device).manual_seed(seed)
    x = torch.as_tensor(m0, device=device, dtype=torch.float32)
    m = F.normalize(x.expand(samples, -1, -1, -1), dim=1)
    if time_ps > 0:
        m = _integrate(net, m, params, time_ps, rng)
    return m.cpu().numpy()
