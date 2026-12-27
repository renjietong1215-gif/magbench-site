"""MagBench adaptation of the NeuralMAG real-space demagnetizing network.

Method reference: https://doi.org/10.1038/s42256-024-00914-7
NeuralMAG architecture copyright (c) 2024 Caiyq, MIT license.
The full license and attribution are in docs/NOTICES.txt.

This inference adapter uses MagBench weights, cell-geometry conditioning,
eight-group normalization and the same projected RK4 solver as MagneX.
"""

from functools import lru_cache
import os
from pathlib import Path

import torch
from torch.nn import functional as F

if __package__:
    from .magnex import _integrate
else:
    from magnex import _integrate


@lru_cache(maxsize=3)
def _load(path, device):
    if not path.is_file():
        raise FileNotFoundError(f"Missing {path.name}. Set MAGBENCH_WEIGHTS to its directory.")
    state = torch.load(path, map_location=device, weights_only=True)

    def parameters(name):
        return state.pop(f"net.{name}.weight"), state.pop(f"net.{name}.bias")

    first = parameters("s1")
    encoder = [(parameters(f"s{i}.down.1"), parameters(f"s{i}.down.2")) for i in range(2, 6)]
    decoder = [(parameters(f"up_{i}.up.1"), parameters(f"up_{i}.up.2")) for i in range(1, 5)]
    last, norm, head = (parameters(f"last_Conv.{i}") for i in (0, 1, 3))
    if state:
        raise ValueError("Unexpected NeuralMAG checkpoint entries")

    def field(m, geometry):
        inputs = torch.cat((m, geometry), dim=1).contiguous(memory_format=torch.channels_last)
        x = F.conv2d(inputs, *first, padding=1)
        levels = []
        for conv, gn in encoder:
            levels.append(x)
            pooled = F.leaky_relu(F.avg_pool2d(x, 2), negative_slope=0.2)
            x = F.group_norm(F.conv2d(pooled, *conv, padding=1), 8, *gn)
        for (conv, gn), skip in zip(decoder, reversed(levels)):
            larger = F.conv_transpose2d(F.relu(x), *conv, stride=2, padding=1)
            x = torch.cat((F.group_norm(larger, 8, *gn), skip), dim=1)
        hidden = F.group_norm(F.conv_transpose2d(x, *last, padding=1), 8, *norm)
        output = F.conv2d(hidden.tanh(), *head)
        return output.sign() * (output.abs().exp() - 1)

    return field


@torch.inference_mode()
def predict(m0, *, system, params, time_ps, seed, samples):
    """Integrate the learned field with the shared film pulse and local torques."""
    if system not in ("film", "spin", "wall"):
        raise ValueError("Choose film, spin or wall")
    directory = Path(os.environ.get("MAGBENCH_WEIGHTS", "weights")).expanduser().resolve()
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    net = _load(directory / f"neuralmag-{system}.pt", device)
    rng = torch.Generator(device=device).manual_seed(seed)
    x = torch.as_tensor(m0, device=device, dtype=torch.float32)
    m = F.normalize(x.expand(samples, -1, -1, -1), dim=1)
    if time_ps > 0:
        m = _integrate(net, m, params, time_ps, rng)
    return m.cpu().numpy()
