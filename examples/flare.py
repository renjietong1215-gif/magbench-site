"""Independent inference for MagBench's P2 v2 rotation-flow tensors.

Method: FLARE, https://arxiv.org/abs/2609.34070v2 (preprint).
The implementation uses the shapes of the MagBench state dictionaries.
It includes the MagBench physical conditioning and macrospin normalization.
Use MAGBENCH_MODEL=flare with examples/reference.py. The optional CUDA
operators are for the film benchmark and require a local CUDA toolkit.
"""
import ctypes
from functools import lru_cache
import math
from pathlib import Path
import subprocess
import tempfile

import torch
import torch.nn.functional as F

_ENCODER = tuple(f"down_blocks.{i}.0" for i in range(4))
_DECODER = tuple(f"up_blocks.{i}.0" for i in range(4))
_NORMS = [f"{block}.norm{i}" for block in (*_ENCODER, "mid1", "mid2", *_DECODER)
          for i in (1, 2)]


@lru_cache(maxsize=4)
def _kernel(arch):
    """Compile once before capture. The mapped shared object survives unlink."""
    with tempfile.TemporaryDirectory() as folder:
        lib = Path(folder) / "film.so"
        subprocess.run(["nvcc", "-O3", "-std=c++17", "-arch=sm_" + arch, "--shared",
                        "-Xcompiler", "-fPIC", "--fmad=false", "--prec-div=true", "--ftz=false",
                        str(Path(__file__).with_name("flare_mix.cu")), "-o", str(lib)], check=True)
        fn = ctypes.CDLL(str(lib)).apply_halo
    fn.argtypes = [ctypes.c_void_p] * 4 + [ctypes.c_int] * 4
    fn.restype = ctypes.c_int
    return fn


def _halo(x, modulation=None):
    """Fuse spatial expansion or conditional modulation into a padded result."""
    x = x.contiguous()
    b, c, h, w = x.shape
    if (not x.is_cuda or x.dtype != torch.float32 or w != 4*h or h not in (2, 4, 8, 16, 32)
            or not 0 < b <= 1024 or not 0 < c <= 256):
        raise ValueError("Expected batched FP32 film features on CUDA")
    if modulation is not None and (
            modulation.shape != (b, 2*c) or modulation.device != x.device or
            modulation.dtype != x.dtype or not modulation.is_contiguous()):
        raise ValueError("Unexpected modulation layout")
    scale = 2 if modulation is None else 1
    out = x.new_empty(b, c, h*scale+2, w*scale+2)
    arch = "".join(map(str, torch.cuda.get_device_capability(x.device)))
    with torch.cuda.device(x.device):
        rc = _kernel(arch)(torch.cuda.current_stream().cuda_stream, x.data_ptr(),
                           None if modulation is None else modulation.data_ptr(),
                           out.data_ptr(), b, c, h, w)
    if rc:
        raise RuntimeError(f"Film CUDA operator returned status {rc}")
    return out


def _pad(x):
    return F.pad(x, (1, 1, 1, 1), mode="replicate")


def _rotate(m, omega):
    """Exponential map for a Cartesian rotation vector, applied pointwise."""
    w, v = omega.transpose(1, 3).transpose(1, 2), m.permute(0, 2, 3, 1)
    angle = torch.linalg.vector_norm(w, dim=3, keepdim=True)
    u = w / angle.clamp_min(1.e-8)
    parallel = (v * u).sum(3, keepdim=True)
    ca = angle.cos()
    q = v * ca + torch.linalg.cross(u, v) * angle.sin() + u * parallel * (1-ca)
    q = torch.where(angle < 1.e-8, v + torch.linalg.cross(w, v), q)
    return F.normalize(q, dim=3, eps=1.e-8).movedim(3, 1)


class _Flow:
    def __init__(self, state, device):
        macro = state.get("_gn2_groups")
        if macro is not None and macro.tolist() != [2]*10 + [8] + [2]*11:
            raise ValueError("Unsupported macrospin normalization")
        self.groups = 8 if macro is None else 2
        self.p = {k.removeprefix("network."): v.to(device) for k, v in state.items()
                  if k.startswith("network.")}
        if (len(self.p) != 164 or self.p["in_conv.weight"].shape != (16, 7, 3, 3)
                or any(x.dtype != torch.float32 for x in self.p.values())):
            raise ValueError("Expected a MagBench P2 v2 rotation-flow state dictionary")
        # A single projection can produce every conditional scale and offset.
        self.weights = [self._params(k+".mod.1") for k in _NORMS]
        self.sizes = [w.shape[0] for w, _ in self.weights]
        self.packed = tuple(torch.cat(ts, 0) for ts in zip(*self.weights))
        # All attention weights come from the checkpoint. Preserve the caller's RNG.
        with torch.random.fork_rng(devices=[]):
            attention = torch.nn.MultiheadAttention(128, 8, batch_first=True, device="cpu")
        attention.load_state_dict({k[len("attn.attn."):]: v for k, v in self.p.items()
                                   if k.startswith("attn.attn.")}, strict=True)
        self.attn = attention.eval().to(device)

    def _params(self, name):
        return self.p[name + ".weight"], self.p[name + ".bias"]

    def _conditions(self, features, step, packed):
        tau = features.new_full((len(features), 1), step / 10)
        phase = math.pi * tau
        embedded = torch.cat((features, tau, phase.sin(), phase.cos()), dim=1)
        for layer in (0, 2):
            embedded = F.silu(F.linear(embedded, *self._params(f"cond_embed.embed.{layer}")))
        if packed:
            return [m.contiguous() for m in F.linear(embedded, *self.packed).split(self.sizes, dim=1)]
        return [F.linear(embedded, *wb) for wb in self.weights]

    def _velocity(self, image, maps, variant):
        rows = iter(maps)
        def residual(a, name):
            bypass = name + ".skip"
            h = a
            for i in (1, 2):
                mod = next(rows)
                gn = self._params(f"{name}.norm{i}.norm")
                h = F.group_norm(h, self.groups, *gn)
                if "fuse" in variant:
                    h = _halo(h, mod)
                else:
                    gain, shift = mod.chunk(2, dim=1)
                    h = _pad(F.silu(h * (1 + gain[:, :, None, None]) + shift[:, :, None, None]))
                h = F.conv2d(h, *self._params(f"{name}.conv{i}"))
            if bypass + ".weight" in self.p:
                a = F.conv2d(a, *self._params(bypass))
            return a + h

        h = F.conv2d(image, *self._params("in_conv"))
        scales = []
        for level, name in enumerate(_ENCODER):
            skip = residual(h, name)
            scales.append(skip)
            h = F.conv2d(_pad(skip), *self._params(f"downsamples.{level}"), stride=2)

        h = residual(h, "mid1")
        tokens = F.group_norm(h, 8, *self._params("attn.norm")).flatten(2).transpose(1, 2)
        att = self.attn(tokens, tokens, tokens, need_weights=False)[0]
        h = residual(h + att.transpose(1, 2).reshape_as(h), "mid2")

        for level, name in enumerate(_DECODER):
            if level == 0:
                h = F.interpolate(h, scale_factor=2, mode="nearest")
            else:
                expanded = (_halo(h) if "up" in variant or "fuse" in variant else
                            _pad(F.interpolate(h, scale_factor=2, mode="nearest")))
                h = F.conv2d(expanded, *self._params(f"upsamples.{level-1}"))
            h = residual(torch.cat((h, scales.pop()), dim=1), name)
        out = F.silu(F.group_norm(h, self.groups, *self._params("out_norm")))
        return F.conv2d(_pad(out), *self._params("out_conv"))

    @torch.no_grad()
    def segment(self, x, z, features, current, variant="base", uniform_y=False):
        """One physical segment, ten Heun steps, independent initial latent per row."""
        if variant not in {"base", "reuse", "up", "fuse", "pack", "packup", "packfuse"}:
            raise ValueError("Unknown velocity operator variant")
        if x.shape != z.shape or x.shape[1:] not in ((3, 1, 1), (3, 32, 128)):
            raise ValueError("Invalid rotation-flow input shape")
        macro = x.shape[-2:] == (1, 1)
        if macro != (self.groups == 2):
            raise ValueError("Wrong checkpoint for this grid")
        m = x.expand(-1, -1, 32, 128).contiguous()
        state = z.expand_as(m).contiguous()
        stem = m.new_empty(len(m), 7, 34, 130)
        stem[:, :3] = _pad(m)
        stem[:, 6:] = _pad(current)

        def velocity(value, maps):
            stem[:, 3:6] = _pad(value)
            v = self._velocity(stem, maps, variant)
            if macro or uniform_y:
                v = v.mean((-1, -2) if macro else (-2,), keepdim=True).expand_as(v)
            return v

        previous = None
        for step in range(10):
            if previous is None or variant == "base":
                previous = self._conditions(features, step, "pack" in variant)
            first = velocity(state, previous)
            previous = self._conditions(features, step + 1, "pack" in variant)
            second = velocity(state + first / 10, previous)
            state = state + (first + second) * .05
        y = _rotate(m, state)
        if macro:
            return y.mean((-1, -2), keepdim=True)
        return y.mean(2, keepdim=True).expand_as(y) if uniform_y else y


@lru_cache(maxsize=3)
def load(path, device):
    """Load only the trusted tensor dictionary for the requested system."""
    if not path.is_file():
        raise FileNotFoundError(f"Missing {path}. Set MAGBENCH_WEIGHTS to its directory.")
    return _Flow(torch.load(path, map_location="cpu", weights_only=True), device)


def forecast(x, params, features, rng, samples, path, current):
    net = load(path, x.device)
    uniform_y = bool(params["periodic_y"] and (x - x[:, :1]).abs().max() < 1.e-6)
    draws = torch.randn((samples, *x.shape), device=x.device, generator=rng, dtype=x.dtype)
    if uniform_y:
        draws = draws[:, :, :1].expand_as(draws).contiguous()
    results = []
    for z in draws.split(64 if x.is_cuda else 8):
        y = net.segment(x.expand(len(z), -1, -1, -1), z, features.expand(len(z), -1),
                        current.expand(len(z), 1, 32, 128), "reuse", uniform_y)
        results.append(y.cpu())
    return torch.cat(results, 0).numpy()
