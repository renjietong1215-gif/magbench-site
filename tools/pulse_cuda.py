"""Time 1,024 complete 10 ns predictions on one CUDA GPU with PyTorch.

From the kit root, put this minimal identity adapter in my_model.py::

    def predict_batch(m0, *, params, time_ps, seeds):
        return m0.clone()

Run it with a CUDA-enabled PyTorch installation::

    python tools/pulse_cuda.py my_model.py --batch 128 --streams 2 --graph --out pulse-cuda.json

Only run trusted adapters. Load your model once, set eval mode and replace the
identity with one prediction per row. The input and return value are FP32
tensors of shape [batch, 3, 32, 128] on the current CUDA device. params is a
Python dictionary of shared SI controls from magbench.pulse.inputs(). The
runner calls 500 ps with current, normalizes the restart in FP32 and calls
9,500 ps without current. It normalizes the final directions in FP64 and
copies all 1,024 full FP32 fields back to host memory before stopping the clock.

seeds is a CUDA int64 vector with a distinct seed per row and leg. Deterministic
models may ignore it. Stochastic adapters must derive their draws from the
supplied seeds, independently of batch size and scheduling. Do not cache results.
Use the current CUDA stream, with no shared mutable scratch space. For --graph,
use fixed-shape GPU operations, read seeds as a tensor and avoid host transfers,
.item(), data-dependent Python branches or lazy initialization during capture.
Python runs at capture time only. Omit --graph for ordinary eager execution.

The report records the median of three synchronized, end-to-end passes.
Loading, graph capture, warm-up and correctness checks are outside the timer.
This is a local timing result for the selected GPU and execution settings.
"""

import argparse
from hashlib import sha256
import importlib.util
import json
from pathlib import Path
from statistics import median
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


def _settings(batch, streams):
    if batch < 1 or pulse.REPEATS % batch:
        raise ValueError(f"--batch must be a positive divisor of {pulse.REPEATS}")
    if not 1 <= streams <= pulse.REPEATS // batch:
        raise ValueError("--streams must be between 1 and the number of batches per pass")


def _load(path):
    spec = importlib.util.spec_from_file_location("magbench_pulse_adapter", path)
    if spec is None or spec.loader is None:
        raise ValueError("Provide a Python file defining predict_batch()")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    sys.path.insert(0, str(path.parent))
    try:
        spec.loader.exec_module(module)
    finally:
        sys.path.pop(0)
    if not callable(getattr(module, "predict_batch", None)):
        raise ValueError(f"{path.name} must define predict_batch(m0, *, params, time_ps, seeds)")
    return module.predict_batch


def _seeds(batch):
    n = pulse.REPEATS
    # Each [2, batch] slab is contiguous for its asynchronous host transfer.
    ids = torch.arange(n * pulse._SEED, n * (pulse._SEED + 2), dtype=torch.int64, device="cpu")
    return ids.reshape(2, n // batch, batch).transpose(0, 1).contiguous()


def _pair(predict, x, params, seeds):
    """All data-dependent checks stay on the device during capture and replay."""
    def leg(m, i, ps):
        y = predict(m, params=dict(params[i]), time_ps=ps, seeds=seeds[i])
        if (not isinstance(y, torch.Tensor) or y.device != x.device or
                y.dtype != torch.float32 or y.shape != x.shape):
            raise ValueError(f"At {ps:g} ps predict_batch must return a {tuple(x.shape)} "
                             f"float32 tensor on {x.device}")
        return y

    mid = leg(x, 0, 500.)
    norm = torch.linalg.vector_norm(mid, dim=1, keepdim=True)
    restart = mid / norm.clamp_min(1e-12)
    final = leg(restart, 1, 9500.).double()
    length = torch.sqrt((final * final).sum(dim=1, keepdim=True))
    # Propagate invalid first legs even if the second prediction ignores them.
    valid = (norm >= 1e-12) & torch.isfinite(norm) & (length >= 1e-12)
    return torch.where(valid, (final / length).float(), float("nan")).contiguous()


def _check(fields):
    if not np.isfinite(fields).all():
        raise ValueError("Each leg must return finite, nonzero spins")
    if np.abs(np.square(fields).sum(axis=1) - 1.).max() > 3e-6:
        raise ValueError("Incomplete or non-unit endpoint delivery")


def _compare(actual, reference):
    difference = np.subtract(actual, reference, dtype=np.float64)
    high = float(np.abs(difference).max())
    rms = float(np.sqrt(np.square(difference).sum(axis=1).mean()))
    if not (high <= 1e-4 and rms <= 1e-5):
        raise ValueError(f"Eager comparison failed (max {high:.3g}, RMS {rms:.3g}). "
                         "Check seed handling and any shared adapter state.")
    return high, rms


class _Slot:
    """Private stream, input and seed storage, graph pool and output per worker."""

    def __init__(self, predict, params, initial, seeds, graph, device):
        self.stream = torch.cuda.Stream(device=device)
        self.stream.wait_stream(torch.cuda.current_stream(device))
        self.predict, self.params = predict, params
        self.graph = None
        with torch.cuda.stream(self.stream):
            self.x = torch.empty_like(initial, device=device)
            self.seeds = torch.empty_like(seeds, device=device)
            for _ in range(3):
                self.load(initial, seeds)
                eager = self.forward()
            self.reference = eager.cpu().numpy()
            _check(self.reference)
            if graph:
                self.load(initial, seeds)
                self.stream.synchronize()
                self.graph = torch.cuda.CUDAGraph()
                with torch.cuda.graph(self.graph, stream=self.stream):
                    self.output = _pair(predict, self.x, params, self.seeds)
                self.graph.replay()
                self.stream.synchronize()

    def load(self, initial, seeds):
        self.x.copy_(initial, non_blocking=True)
        self.seeds.copy_(seeds, non_blocking=True)

    def forward(self):
        if self.graph is None:
            return _pair(self.predict, self.x, self.params, self.seeds)
        self.graph.replay()
        return self.output


def _measure(predict, batch, streams, graph):
    device = torch.device("cuda", torch.cuda.current_device())
    m0, on, off = pulse.inputs()
    n = pulse.REPEATS
    initial = torch.empty((n, *m0.shape), dtype=torch.float32, device="cpu", pin_memory=True)
    initial.copy_(torch.from_numpy(m0))
    seeds = _seeds(batch).pin_memory()
    host = torch.empty_like(initial, pin_memory=True)
    workers = [_Slot(predict, (on, off), initial[i*batch:(i+1)*batch], seeds[i], graph, device)
               for i in range(streams)]
    times = []
    peak = 0
    max_abs = rms = 0.
    for _ in range(3):
        host.fill_(float("nan"))
        torch.cuda.synchronize(device)
        torch.cuda.reset_peak_memory_stats(device)
        start = perf_counter_ns()
        for i, first in enumerate(range(0, n, batch)):
            slot = workers[i % streams]
            rows = slice(first, first + batch)
            with torch.cuda.stream(slot.stream):
                slot.load(initial[rows], seeds[i])
                host[rows].copy_(slot.forward(), non_blocking=True)
        torch.cuda.synchronize(device)
        times.append((perf_counter_ns() - start) * 1e-9)
        peak = max(peak, torch.cuda.max_memory_reserved(device))
        delivered = host.numpy()
        _check(delivered)
        # Compare the first timed batch of every stream, using its own row seeds.
        for i, worker in enumerate(workers):
            high, error = _compare(delivered[i*batch:(i+1)*batch], worker.reference)
            max_abs, rms = max(high, max_abs), max(error, rms)

    seconds = median(times)
    metrics = pulse_accuracy.evaluate(delivered)
    metrics.pop("count")
    metrics.update(seconds=seconds, fields_per_s=n / seconds)
    info = dict(gpu=torch.cuda.get_device_name(device), torch_version=str(torch.__version__),
                cuda_version=str(torch.version.cuda), batch=batch, streams=streams, graph=graph,
                repeats=n, pass_seconds=times, reserved_MiB=peak / 2**20,
                eager_max_abs=max_abs, eager_rms=rms)
    return metrics, info


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("adapter", type=Path, help="trusted Python file exposing predict_batch()")
    parser.add_argument("--batch", type=int, default=128, help="positive divisor of 1024 (default 128)")
    parser.add_argument("--streams", type=int, default=1, help="CUDA streams on one GPU (default 1)")
    parser.add_argument("--graph", action="store_true", help="capture both legs in one graph per stream")
    parser.add_argument("--name", help="model name, defaulting to the adapter filename stem")
    parser.add_argument("--out", type=Path, default=Path("pulse-cuda.json"))
    parser.add_argument("--force", action="store_true", help="replace an existing result JSON")
    args = parser.parse_args(argv)
    try:
        _settings(args.batch, args.streams)
        name = (args.name if args.name is not None else args.adapter.stem).strip()
        if not 1 <= len(name) <= 64 or not name.isprintable():
            raise ValueError("Use a printable model name with 1 to 64 characters")
        if args.out.suffix.lower() != ".json":
            raise ValueError("--out must end in .json")
        if args.out.exists() and not args.force:
            raise ValueError(f"{args.out} exists. Choose a new --out or use --force")
        if torch is None or not torch.cuda.is_available():
            raise ValueError("A CUDA GPU and CUDA-enabled PyTorch are required. "
                             "No timing was recorded.")
        path = args.adapter.resolve(strict=True)
        digest = sha256(path.read_bytes()).hexdigest()
        predict = _load(path)
        torch.backends.cuda.matmul.allow_tf32 = False
        torch.backends.cudnn.allow_tf32 = False
        torch.backends.cudnn.benchmark = False
        with torch.no_grad():
            metrics, info = _measure(predict, args.batch, args.streams, args.graph)
        report = dict(protocol=suite.VERSION, model=name, adapter_sha256=digest,
                      dimensions={"pulse": metrics}, pulse_info=info)
        content = json.dumps(report, ensure_ascii=False, allow_nan=False, indent=2)
        args.out.parent.mkdir(parents=True, exist_ok=True)
        with args.out.open("w" if args.force else "x", encoding="utf-8") as stream:
            stream.write(content + "\n")
    except (ValueError, TypeError, ImportError, OSError, RuntimeError) as exc:
        parser.error(str(exc))
    print(f"{name} on {info['gpu']}  |  1,024 × 10 ns  |  "
          f"{metrics['seconds']:.6g} s  |  {metrics['fields_per_s']:.6g} fields/s")
    print(f"Field RMS {metrics['error']:.6f}  |  Sign agreement {metrics['agree']}/1024")
    print(f"Saved {args.out}")


if __name__ == "__main__":
    main()
