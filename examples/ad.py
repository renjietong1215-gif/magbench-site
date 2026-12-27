"""Schaffer–Exl AD inference for MagBench. Use MAGBENCH_MODEL=ad with reference.py.

Method reference: https://doi.org/10.1088/2632-2153/aebff4
Original software copyright (c) 2026 Sebastian Schaffer, Lukas Exl.
The MIT license and attribution are in docs/NOTICES.txt.

The system-specific models use a three-site latent energy, an antisymmetric
operator and positive damping. MagBench conditions the energy on the physical
inputs and adds thermal noise after each latent integration step.
"""

from functools import lru_cache
import math

import torch
from torch.nn import functional as F


# Tsitouras fifth-order explicit Runge–Kutta tableau, without the error estimator.
_TSIT5 = (
    (0.161,),
    (-0.008480655492356989, 0.335480655492357),
    (2.8971530571054935, -6.359448489975075, 4.3622954328695815),
    (5.325864828439257, -11.748883564062828, 7.4955393428898365, -0.09249506636175525),
    (5.86145544294642, -12.92096931784711, 8.159367898576159,
     -0.071584973281401, -0.028269050394068383),
    (0.09646076681806523, 0.01, 0.4798896504144996, 1.379008574103742,
     -3.290069515436081, 2.324710524099774),
)


@lru_cache(maxsize=3)
def _load(path, device):
    if not path.is_file():
        raise FileNotFoundError(f"Missing {path.name}. Set MAGBENCH_WEIGHTS to its directory.")
    values = torch.load(path, map_location=device, weights_only=True)
    return {key.removeprefix("net.par."): value for key, value in values.items()}


def _gelu(x):
    return F.gelu(x, approximate="tanh")


def _encode(x, weights):
    for i in range(4):
        prefix = f"ae/encoder/Adjusted_{i}/Conv_"
        for j in (0, 1):
            name = f"{prefix}{j}"
            kernel = weights[name + "/kernel"]
            if j:
                # Average adjacent sites on odd-length axes before downsampling.
                for axis in (-1, -2):
                    n = x.shape[axis]
                    if n > 1 and n % 2:
                        x = (x.narrow(axis, 0, n - 1) + x.narrow(axis, 1, n - 1)) / 2
            x = _gelu(F.conv2d(x, kernel, weights[name + "/bias"],
                               stride=kernel.shape[-2:] if j else 1))
    latent = F.conv2d(x, weights["ae/encoder/Conv_lat/kernel"])
    return latent.squeeze(2).transpose(1, 2).contiguous()


def _decode(z, weights):
    x = z.transpose(1, 2).unsqueeze(2).contiguous()
    for i in range(4):
        for j in (0, 1):
            name = f"ae/decoder/ConvTransposeBlock_{i}/ConvTranspose_{j}"
            kernel = weights[name + "/kernel"]
            x = _gelu(F.conv_transpose2d(x, kernel, weights[name + "/bias"],
                                         stride=1 if j else kernel.shape[-2:]))
        if i == 2:
            for axis in (-1, -2):
                interpolation = weights[f"net.resize_2_{-axis - 1}"]
                x = (x.movedim(axis, -1) @ interpolation.T).movedim(-1, axis)
    return F.conv2d(x, weights["ae/decoder/Conv_rec/kernel"])


def _mlp(x, weights, name):
    x = F.linear(x, weights[name + ".0.weight"], weights[name + ".0.bias"])
    return F.linear(F.silu(x), weights[name + ".2.weight"], weights[name + ".2.bias"])


def _dynamics(weights, controls, alpha):
    """Precompute the condition-dependent terms and return the latent velocity."""
    q = "vf/energy_model/quadratic_energy/"
    d = "vf/energy_model/deep_energy/Conv_"
    quadratic = weights[q + "quadratic/kernel"]
    external = controls @ weights[q + "external/kernel"] + weights[q + "external/bias"]
    window = weights[d + "0/kernel"].reshape(3, 135, 128)
    projection = window[:, :128].reshape(384, 128)
    offset = controls @ window[:, 128:].sum(0) + weights[d + "0/bias"]
    hidden, bias = weights[d + "1/kernel"], weights[d + "1/bias"]
    readout, shift = weights[d + "2/kernel"], weights[d + "2/bias"]
    a, b = weights["vf/a"], weights["vf/b"]
    skew = a.T - a
    friction = b.T @ b + F.softplus(weights["vf/raw_beta"]) * weights["identity"]

    def velocity(z):
        # Each site participates in up to three overlapping energy windows.
        patches = z.unfold(1, 3, 1).transpose(2, 3).flatten(2)
        u = patches @ projection + offset
        v = _gelu(u) @ hidden + bias
        energy = (_gelu(v) @ readout + shift).sum(dim=(1, 2), keepdim=True)
        # Differentiate the scalar energy explicitly, without a training graph.
        dv = (energy.sigmoid() * readout.T).expand_as(v)
        du = torch.ops.aten.gelu_backward(dv, v, approximate="tanh") @ hidden.T
        gradient = torch.ops.aten.gelu_backward(du, u, approximate="tanh") @ projection.T
        gradient += (patches @ quadratic - external) @ quadratic.T
        pieces = gradient.chunk(3, dim=-1)
        total = sum(F.pad(piece, (0, 0, i, 2 - i)) for i, piece in enumerate(pieces))
        total += 0.002 * z
        return total @ skew - (alpha / 0.4) * (total @ friction)

    return velocity


def forecast(x, params, features, time_ps, rng, samples, path, current):
    """Return raw endpoints on the input grid. The public adapter supplies SI features."""
    weights = _load(path, x.device)
    initial = _encode(x.expand(1, 3, 32, 128).contiguous(), weights)
    # Each latent site sees the average signed current over its footprint.
    j = F.adaptive_avg_pool2d(current[None, None], (1, initial.size(1)))
    physical = features[:23].expand(1, initial.size(1), 23)
    controls = _mlp(torch.cat((physical, j.view(1, -1, 1)), dim=-1), weights, "condmap")
    alpha = x.new_tensor(params["alpha"])
    velocity = _dynamics(weights, controls[:, 1:-1], alpha)
    steps = max(1, math.ceil(time_ps / 500.001))
    h = (x.new_tensor(time_ps * 1e-12) * 1e12) / (10000 * steps)
    scale = (x.new_tensor(params["temperature_K"]) * alpha / 90 * h * 10).sqrt()
    std = F.softplus(_mlp(controls, weights, "noise")) * scale
    z = initial.expand(samples, -1, -1)
    for _ in range(steps):
        stages = [velocity(z)]
        for i, row in enumerate(_TSIT5):
            value = z
            for coeff, rate in zip(row, stages, strict=True):
                value = value + (h * coeff) * rate
            if i < 5:
                stages.append(velocity(value))
        z = value + std * torch.randn(z.shape, generator=rng, device=x.device, dtype=x.dtype)

    reconstruction = _decode(initial, weights)
    outputs = []
    for chunk in z.split(64 if x.is_cuda else 8):
        change = _decode(chunk, weights) - reconstruction
        if x.shape[-2:] == (1, 1):
            change = change.mean((-2, -1), keepdim=True)
        elif params["periodic_y"] and (x - x[:, :1]).abs().max() < 1e-6:
            change = change.mean(2, keepdim=True)
        outputs.append(x + change)
    return torch.cat(outputs).cpu().numpy()
