"""Run a Python adapter locally. Only load adapter code that you trust."""
import argparse
from hashlib import sha256
import importlib.util
import json
from pathlib import Path
import sys

from . import SYSTEMS, VERSION as PHYSICS_VERSION
from .suite import DIMENSIONS, VERSION, evaluate


def load_adapter(path):
    spec = importlib.util.spec_from_file_location("magbench_user_adapter", path)
    if spec is None or spec.loader is None:
        raise ValueError("Provide a Python file exposing predict()")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    sys.path.insert(0, str(path.parent))
    try:
        spec.loader.exec_module(module)
    finally:
        sys.path.pop(0)
    if not callable(getattr(module, "predict", None)):
        raise ValueError(f"{path.name} must define predict(m0, *, system, params, time_ps, seed, samples)")
    return module.predict


def _print_physics(report):
    print("    Physics check            Mean     Passed")
    for r in report["results"]:
        print(f'G{r["gate"]}  {r["name"]:<22} {r["score"]:6.2f}     {r["passed"]}/{r["count"]}')


def _print_report(report):
    if report["protocol"] == PHYSICS_VERSION:
        _print_physics(report)
        return
    for dimension, values in report["dimensions"].items():
        print()
        print("Cost on this machine (batch size 1)" if dimension == "cost" else dimension.title())
        if dimension == "physics":
            _print_physics(values)
        else:
            for key, value in values.items():
                text = "N/A" if value is None else f"{value:.6g}"
                print(f"    {key:<24} {text}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("adapter", type=Path, help="Python file exposing predict()")
    parser.add_argument("--dimension", choices=[*DIMENSIONS, "all"], default="physics",
                        help="run a dimension or the full suite (default: physics)")
    parser.add_argument("--system", choices=["all", *SYSTEMS],
                        help="restrict the physics checks to one system (default: all)")
    parser.add_argument("--name", help="display name in the comparison table")
    parser.add_argument("--out", type=Path, default=Path("result.json"))
    parser.add_argument("--stochastic", action="store_true",
                        help="sample 1,024 independent film restarts per condition (slow)")
    parser.add_argument("--force", action="store_true", help="replace an existing result JSON")
    args = parser.parse_args()
    if args.system is not None and args.dimension != "physics":
        parser.error("--system is only valid with --dimension physics")
    if args.stochastic and args.dimension not in ("physics", "all"):
        parser.error("--stochastic requires --dimension physics or all")
    if args.out.suffix.lower() != ".json":
        parser.error("--out must end in .json")
    if args.out.exists() and not args.force:
        parser.error(f"{args.out} exists. Choose a new --out or use --force")
    try:
        path = args.adapter.resolve(strict=True)
        digest = sha256(path.read_bytes()).hexdigest()
        predict = load_adapter(path)
        if args.dimension == "physics":
            print(f"{PHYSICS_VERSION}  |  {args.system or 'all'}  |  {args.adapter.name}", flush=True)
        else:
            print(f"{VERSION}  |  {args.dimension}  |  {args.adapter.name}", flush=True)
        if args.stochastic and args.system in (None, "film", "all"):
            print("Sampling 1,024 independent film restarts per condition.", flush=True)
        report = evaluate(predict, dimension=args.dimension, system=args.system,
                          name=args.name or path.stem, stochastic=args.stochastic)
        report["adapter_sha256"] = digest
        if "physics" in report.get("dimensions", {}):
            report["dimensions"]["physics"]["adapter_sha256"] = digest
        content = json.dumps(report, indent=2, ensure_ascii=False, allow_nan=False)
        args.out.parent.mkdir(parents=True, exist_ok=True)
        with args.out.open("w" if args.force else "x", encoding="utf-8") as f:
            f.write(content + "\n")
    except (ValueError, OSError, ImportError, TypeError) as exc:
        parser.error(str(exc))
    _print_report(report)
    print(f"Saved {args.out}. Open it in the MagBench results viewer.")


if __name__ == "__main__":
    main()
