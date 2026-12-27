"""Run six MagBench reference models with PyTorch 2.6 or newer.

Set MAGBENCH_WEIGHTS to the directory containing fno-film.pt, fno-spin.pt
and fno-wall.pt. Set MAGBENCH_MODEL to unet, ad, flare, magnex or neuralmag for the corresponding
files. Only the checkpoints for the requested systems are loaded.

FNO and U-Net predict changes in Cartesian magnetization. Schaffer–Exl AD
evolves a latent trajectory and decodes its change. MagneX and NeuralMAG
combine demagnetizing-field networks with time integration. The evaluator normalizes
the resulting directions. Each thermal draw has independent noise.
"""

from functools import lru_cache
import os
from pathlib import Path

import torch
from torch import nn
from torch.nn import functional as F

if __package__:
    from . import ad, flare, magnex, neuralmag
else:
    import ad
    import flare
    import magnex
    import neuralmag


class _SpectralLayer(nn.Module):
    def __init__(self):
        super().__init__()
        self.weights = nn.Parameter(torch.empty(16 * 12, 32, 32, 2))
        self.mix = nn.Conv2d(32, 32, 1)
        self.norm = nn.GroupNorm(8, 32)

    def forward(self, x):
        batch, channels, h, w = x.shape
        spectrum = torch.fft.rfft2(x, norm="ortho")
        modes = torch.cat((spectrum[:, :, :8, :12], spectrum[:, :, -8:, :12]), dim=2)
        modes = modes.flatten(2).permute(2, 0, 1).contiguous()
        mixed = torch.bmm(modes, torch.view_as_complex(self.weights))
        mixed = mixed.permute(1, 2, 0).reshape(batch, channels, 16, 12)
        output = torch.zeros_like(spectrum)
        output[:, :, :8, :12] = mixed[:, :, :8]
        output[:, :, -8:, :12] = mixed[:, :, 8:]
        # A real inverse requires Hermitian symmetry in the kx=0 column.
        # The x Nyquist column is already zero outside the retained band.
        dc = output[..., 0]
        output[..., 0] = 0.5 * (dc + dc.flip(-1).roll(1, -1).conj())
        update = torch.fft.irfft2(output, s=(h, w), norm="ortho")
        return F.gelu(self.norm(self.mix(x) + update))


class _FNO(nn.Module):
    def __init__(self):
        super().__init__()
        self.encoder = nn.Conv2d(36, 32, 1)
        self.layers = nn.Sequential(*(_SpectralLayer() for _ in range(5)))
        self.out = nn.Sequential(nn.Conv2d(32, 96, 1), nn.GELU(), nn.Conv2d(96, 3, 1))

    def forward(self, x):
        hidden = self.encoder(F.pad(x, (8, 8, 8, 8)))
        return self.out(self.layers(hidden))[:, :, 8:-8, 8:-8]


class _Residual(nn.Module):
    def __init__(self, a, b):
        super().__init__()
        self.skip = nn.Identity() if a == b else nn.Conv2d(a, b, 1)
        self.body = nn.Sequential(
            nn.Conv2d(a, b, 3, padding=1), nn.GroupNorm(8, b), nn.SiLU(),
            nn.Conv2d(b, b, 3, padding=1), nn.GroupNorm(8, b),
        )

    def forward(self, x):
        return F.silu(self.body(x) + self.skip(x))


class _UNet(nn.Module):
    def __init__(self):
        super().__init__()
        widths = (36, 24, 40, 64, 80)
        self.down = nn.ModuleList(_Residual(a, b) for a, b in zip(widths, widths[1:]))
        self.mid = nn.Sequential(_Residual(80, 80), _Residual(80, 80))
        self.up = nn.ModuleList([_Residual(144, 64), _Residual(104, 40), _Residual(64, 24)])
        self.head = nn.Conv2d(24, 3, 1)

    def forward(self, x):
        x = x.contiguous(memory_format=torch.channels_last)
        levels = [self.down[0](x)]
        for block in self.down[1:]:
            levels.append(block(F.avg_pool2d(levels[-1], 2)))
        x = self.mid(levels.pop())
        for block, skip in zip(self.up, reversed(levels)):
            x = F.interpolate(x, size=skip.shape[-2:], mode="bilinear", align_corners=False)
            x = block(torch.cat((x, skip), dim=1))
        return self.head(x)


@lru_cache(maxsize=6)
def _load(path, model, device):
    if not path.is_file():
        raise FileNotFoundError(f"Missing {path.name}. Set MAGBENCH_WEIGHTS to its directory.")
    state = torch.load(path, map_location="cpu", weights_only=True)
    # The checkpoint also stores fixed grids. Inference builds cell-centred
    # coordinates for each request, so these two buffers are unused.
    params = {key.removeprefix("backbone."): value for key, value in state.items()
              if key not in ("backbone.xy", "backbone.freq")}
    with torch.random.fork_rng(devices=[]):
        network = _FNO() if model == "fno" else _UNet()
    network.load_state_dict(params, strict=True)
    return network.to(device).eval()


def _encode(x, p, time_ps):
    """23 SI inputs and four time features, including the contact geometry."""
    h, w = x.shape[-2:]
    physical = x.new_tensor([
        p["temperature_K"], p["alpha"], *p["B_T"], p["Ms_A_m"], p["A_J_m"],
        p["Ku_J_m3"], p["D_J_m2"], *p["cell_m"], p.get("J_A_m2", 0),
        p.get("fixed_py", 0), p["periodic_y"], p.get("polarization", 0),
        p.get("mask_x_m", 0), p.get("mask_y_m", 0), p.get("mask_halfwidth_m", 0),
        w, h, p["gamma_rad_s_T"], p["shape_compensated"],
    ])
    scale = x.new_tensor([
        300, 0.5, 1, 1, 1, 8e5, 15e-12, 8e5, 0.00325, 4e-9, 4e-9, 4e-9, 1.5e12,
        1, 1, 1, 256e-9, 256e-9, 256e-9, 256, 256, 1.7595e11, 1,
    ])
    normalized = physical / scale
    normalized[2:5] = torch.asinh(normalized[2:5] * 100) / 4
    # Match the training convention of casting seconds to float32 first.
    t = x.new_tensor(time_ps * 1e-12) * 1e12
    time = torch.stack((t / 3500, torch.log1p(t) / 8, torch.log1p(40 * t) / 10,
                        torch.sqrt(t / 1000)))
    sigma = (physical[0] * physical[1] / 90).sqrt() * (t / (t + 1)).sqrt()
    return torch.cat((normalized, time)), sigma


@torch.inference_mode()
def predict(m0, *, system, params, time_ps, seed, samples):
    model = os.environ.get("MAGBENCH_MODEL", "fno").strip().lower()
    if model in ("magnex", "neuralmag"):
        adapter = magnex if model == "magnex" else neuralmag
        return adapter.predict(m0, system=system, params=params, time_ps=time_ps,
                               seed=seed, samples=samples)
    if model not in ("fno", "unet", "ad", "flare") or system not in ("film", "spin", "wall"):
        raise ValueError("Choose fno, unet, ad, flare, magnex or neuralmag and a system from film, spin, wall.")
    directory = Path(os.environ.get("MAGBENCH_WEIGHTS", "weights")).expanduser().resolve()
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    path = directory / f"{model}-{system}.pt"
    x = torch.as_tensor(m0, device=device, dtype=torch.float32)
    if time_ps == 0:
        return x.expand(samples, -1, -1, -1).cpu().numpy()
    features, sigma = _encode(x, params, time_ps)
    rng = torch.Generator(device=device).manual_seed(seed)
    h, w = (32, 128) if system == "spin" else x.shape[-2:]
    current = magnex.current_map(x, params, shape=(h, w))
    if model == "flare":
        return flare.forecast(x, params, features, rng, samples, path, current)
    if model == "ad":
        return ad.forecast(x, params, features, time_ps, rng, samples, path, current)
    net = _load(path, model, device)
    noise = torch.randn((samples, *x.shape), device=device, generator=rng, dtype=x.dtype) * sigma

    # A single spin is lifted to a constant field, including its noise vector.
    # Reduce its predicted displacement back to one spin after the network.
    cols = (torch.arange(w, dtype=x.dtype, device=device) + 0.5 - w / 2) * 2 / w
    rows = (torch.arange(h, dtype=x.dtype, device=device) + 0.5 - h / 2) * 2 / h
    yy, xx = torch.meshgrid(rows, cols, indexing="ij")
    maps = torch.cat((torch.stack((xx, yy, current)),
                      features[:, None, None].expand(-1, h, w)))
    outputs = []
    # Bound activation memory even for the full thermal ensemble.
    for z in noise.split(64 if device.type == "cuda" else 8):
        shape = (len(z), -1, h, w)
        field = torch.cat((x.expand(shape), z.expand(shape), maps.expand(shape)), dim=1)
        delta = net(field)
        if system == "spin":
            delta = delta.mean(dim=(-2, -1), keepdim=True)
        elif params["periodic_y"] and (x - x[:, :1]).abs().max() < 1e-6:
            delta = delta.mean(dim=2, keepdim=True)
        outputs.append(x + delta)
    return torch.cat(outputs).cpu().numpy()
