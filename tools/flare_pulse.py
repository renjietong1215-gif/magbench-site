"""Run the MagBench FLARE 10 ns current pulse on one CUDA GPU.

From the kit root, install CUDA-enabled PyTorch and download the film weights.

    python tools/fetch_weights.py flare film
    python tools/flare_pulse.py --batch 128 --streams 2 --graph --out flare-pulse.json

Set MAGBENCH_WEIGHTS to a different checkpoint directory if needed. The
default file is weights/flare-film.pt. Each pass starts with 1,024 identical
films at 0 K, applies a 500 ps pulse and relaxes each prediction for 9,500 ps.
The timer includes fresh GPU latent draws, host input transfers, both segments,
normalization and delivery of every terminal field to host memory.

The runner first computes 1,024 eager base outputs with the chosen batch size.
All three timed passes must reproduce every float32 output bit for bit before
the runner reports a time. It reports the median and checks the final pass
against the numerical pulse reference. These are local measurements.
"""

import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
from statistics import median
from subprocess import CalledProcessError
import sys
from time import perf_counter_ns

import numpy as np

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from magbench import pulse, pulse_accuracy, suite

try:
    import torch
except ImportError:
    torch = None


VARIANTS = ("base", "reuse", "up", "fuse", "pack", "packup", "packfuse")
_SHAPE = (3, 32, 128)


def _settings(batch, streams):
    if batch < 1 or pulse.REPEATS % batch:
        raise ValueError("Batch size must be a positive divisor of 1,024")
    if streams not in (1, 2, 4, 8) or streams * batch > pulse.REPEATS:
        raise ValueError("Use 1, 2, 4 or 8 streams, with at least one batch per stream")


def _checkpoint():
    return Path(os.environ.get("MAGBENCH_WEIGHTS", "weights")).expanduser() / "flare-film.pt"


def _noise(device, count, first=0):
    """Draw per-row latents outside the graph, including during timed passes."""
    if not 0 <= first < first + count <= pulse.REPEATS:
        raise ValueError("Invalid global row range")
    generator = torch.Generator(device=device)
    z = torch.empty((2, count, *_SHAPE), device=device, dtype=torch.float32)
    for leg in range(2):
        start = pulse.REPEATS * (pulse._SEED + leg) + first
        for offset, field in enumerate(z[leg].unbind()):
            generator.manual_seed(start + offset)
            field.normal_(generator=generator)
    return z


def _controls(x, on, off):
    """Prepare the two fixed feature vectors and current maps for this batch."""
    from examples import magnex, reference
    controls = []
    for params, ps in ((on, 500.), (off, 9500.)):
        features, _ = reference._encode(x[0], params, ps)
        current = magnex.current_map(x[0], params, shape=_SHAPE[1:])
        controls.append((features.expand(len(x), -1).contiguous(),
                         current.expand(len(x), 1, -1, -1).contiguous()))
    return controls


def _pair(net, x, z, controls, variant):
    def segment(state, leg):
        y = net.segment(state, z[leg], *controls[leg], variant=variant)
        if (not isinstance(y, torch.Tensor) or y.shape != x.shape
                or y.device != x.device or y.dtype != torch.float32):
            raise ValueError("FLARE must return a float32 field matching the input shape and device")
        return y

    mid = segment(x, 0)
    norm = torch.linalg.vector_norm(mid, dim=1, keepdim=True)
    restart = mid / norm.clamp_min(1e-12)
    final = segment(restart, 1).double()
    length = torch.sqrt((final * final).sum(dim=1, keepdim=True))
    good = torch.isfinite(norm) & (norm >= 1e-12) & (length >= 1e-12)
    return torch.where(good, (final / length).float(), float("nan")).contiguous()


def _require_exact(actual, expected):
    shape = (pulse.REPEATS, *_SHAPE)
    if any(x.dtype != np.float32 or x.shape != shape for x in (actual, expected)):
        raise ValueError("Expected all 1,024 float32 terminal fields")
    if not np.array_equal(actual.view(np.uint32), expected.view(np.uint32)):
        raise ValueError("A delivered field differs from eager base. No timing was recorded.")


class _Worker:
    """Give each CUDA stream independent graph storage and input buffers."""

    def __init__(self, device, net, initial, on, off, first, variant, graph):
        self.stream = torch.cuda.Stream(device=device)
        self.stream.wait_stream(torch.cuda.current_stream(device))
        self.net, self.variant, self.graph = net, variant, None
        with torch.cuda.stream(self.stream):
            self.x = initial.to(device, non_blocking=True)
            self.z = _noise(device, len(initial), first)
            self.controls = _controls(self.x, on, off)
            for _ in range(2):
                self.forward()
            if graph:
                self.stream.synchronize()
                self.graph = torch.cuda.CUDAGraph()
                with torch.cuda.graph(self.graph, stream=self.stream):
                    self.out = _pair(net, self.x, self.z, self.controls, variant)
                self.graph.replay()
        self.stream.synchronize()

    def forward(self):
        if self.graph is None:
            return _pair(self.net, self.x, self.z, self.controls, self.variant)
        self.graph.replay()
        return self.out


def _base(net, device, initial, on, off, batch):
    """Evaluate every row in ordinary eager mode without retaining GPU outputs."""
    baseline = torch.empty_like(initial, pin_memory=True)
    x = initial[:batch].to(device)
    controls = _controls(x, on, off)
    for first in range(0, len(initial), batch):
        rows = slice(first, first + batch)
        x.copy_(initial[rows], non_blocking=True)
        y = _pair(net, x, _noise(device, batch, first), controls, "base")
        baseline[rows].copy_(y, non_blocking=True)
    torch.cuda.synchronize(device)
    fields = baseline.numpy()
    pulse_accuracy.evaluate(fields)
    return fields


def _measure(net, batch, streams, graph, variant, device):
    _settings(batch, streams)
    n = pulse.REPEATS
    m0, on, off = pulse.inputs()
    initial = torch.empty((n, *_SHAPE), dtype=torch.float32, pin_memory=True, device="cpu")
    initial.copy_(torch.from_numpy(m0))
    host = torch.empty_like(initial, pin_memory=True)
    expected = _base(net, device, initial, on, off, batch)
    torch.cuda.empty_cache()
    workers = [_Worker(device, net, initial[i*batch:(i+1)*batch], on, off, i*batch, variant, graph)
               for i in range(streams)]
    times = []
    peak = 0
    for _ in range(3):
        host.fill_(float("nan"))
        torch.cuda.synchronize(device)
        torch.cuda.reset_peak_memory_stats(device)
        start = perf_counter_ns()
        z = _noise(device, n)
        for worker in workers:
            worker.stream.wait_stream(torch.cuda.current_stream(device))
        for i, first in enumerate(range(0, n, batch)):
            worker = workers[i % streams]
            rows = slice(first, first + batch)
            with torch.cuda.stream(worker.stream):
                worker.x.copy_(initial[rows], non_blocking=True)
                worker.z.copy_(z[:, rows], non_blocking=True)
                host[rows].copy_(worker.forward(), non_blocking=True)
        torch.cuda.synchronize(device)
        times.append((perf_counter_ns() - start) * 1e-9)
        del z
        peak = max(peak, torch.cuda.max_memory_reserved(device))
        _require_exact(host.numpy(), expected)

    seconds = median(times)
    metrics = pulse_accuracy.evaluate(host.numpy())
    metrics.pop("count")
    metrics.update(seconds=seconds, fields_per_s=n / seconds)
    info = dict(gpu=torch.cuda.get_device_name(device), torch_version=str(torch.__version__),
                cuda_version=str(torch.version.cuda), batch=batch, streams=streams, graph=graph,
                variant=variant, repeats=n, pass_seconds=times, reserved_MiB=peak / 2**20,
                eager_exact=True, eager_rows=n, eager_max_abs=0., eager_rms=0.,
                output_sha256=sha256(host.numpy().tobytes()).hexdigest())
    return metrics, info


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--batch", type=int, default=128, help="batch size dividing 1,024")
    parser.add_argument("--streams", type=int, choices=(1, 2, 4, 8), default=1)
    parser.add_argument("--graph", action="store_true", help="capture both segments per stream")
    parser.add_argument("--variant", choices=VARIANTS, default="reuse")
    parser.add_argument("--out", type=Path, default=Path("flare-pulse.json"))
    parser.add_argument("--force", action="store_true", help="replace an existing output report")
    args = parser.parse_args(argv)
    try:
        _settings(args.batch, args.streams)
        if args.out.suffix.lower() != ".json":
            raise ValueError("--out must end in .json")
        if args.out.exists() and not args.force:
            raise ValueError(f"{args.out} exists. Choose a new --out or use --force")
        if torch is None or not torch.cuda.is_available():
            raise ValueError("A CUDA GPU and CUDA-enabled PyTorch are required. No timing was recorded.")
        from examples import flare
        path = _checkpoint()
        if not path.is_file():
            raise ValueError("Missing flare-film.pt. Run python tools/fetch_weights.py flare film "
                             "or set MAGBENCH_WEIGHTS to your checkpoint directory.")
        device = torch.device("cuda", torch.cuda.current_device())
        torch.backends.cuda.matmul.allow_tf32 = False
        torch.backends.cudnn.allow_tf32 = False
        torch.backends.cudnn.benchmark = False
        with torch.no_grad():
            net = flare.load(path, device)
            metrics, info = _measure(net, args.batch, args.streams, args.graph, args.variant, device)
        info["weights_sha256"] = sha256(path.read_bytes()).hexdigest()
        digest = sha256(Path(flare.__file__).read_bytes()).hexdigest()
        report = dict(protocol=suite.VERSION, model="FLARE", adapter_sha256=digest,
                      dimensions={"pulse": metrics}, pulse_info=info)
        payload = json.dumps(report, allow_nan=False, indent=2)
        args.out.parent.mkdir(parents=True, exist_ok=True)
        with args.out.open("w" if args.force else "x", encoding="utf-8") as f:
            f.write(payload + "\n")
    except (ValueError, TypeError, OSError, ImportError, RuntimeError, CalledProcessError) as exc:
        parser.error(str(exc))
    print(f"FLARE on {info['gpu']}  |  1,024 × 10 ns  |  "
          f"{metrics['seconds']:.6g} s  |  {metrics['fields_per_s']:.6g} fields/s")
    print(f"Field RMS {metrics['error']:.6f}  |  Sign agreement {metrics['agree']}/1024")
    print(f"Saved {args.out}")


if __name__ == "__main__":
    main()
