"""Run a Python adapter locally. Only load adapter code that you trust."""
import argparse
from hashlib import sha256
import importlib.util
import json
from pathlib import Path
import sys

from . import evaluate, SYSTEMS, VERSION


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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("adapter", type=Path, help="Python file exposing predict()")
    parser.add_argument("--system", choices=["all", *SYSTEMS], default="all")
    parser.add_argument("--name", help="display name in the comparison table")
    parser.add_argument("--out", type=Path, default=Path("result.json"))
    parser.add_argument("--stochastic", action="store_true",
                        help="sample 1,024 independent film restarts per condition (slow)")
    parser.add_argument("--force", action="store_true", help="replace an existing result JSON")
    args = parser.parse_args()
    if args.out.suffix.lower() != ".json":
        parser.error("--out must end in .json")
    if args.out.exists() and not args.force:
        parser.error(f"{args.out} exists. Choose a new --out or use --force")
    try:
        path = args.adapter.resolve(strict=True)
        digest = sha256(path.read_bytes()).hexdigest()
        predict = load_adapter(path)
        print(f"{VERSION}  |  {args.system}  |  {args.adapter.name}", flush=True)
        if args.stochastic and args.system in ("film", "all"):
            print("Sampling 1,024 independent film restarts per condition.", flush=True)
        report = evaluate(predict, system=args.system, name=args.name or path.stem,
                          stochastic=args.stochastic)
        report["adapter_sha256"] = digest
        content = json.dumps(report, indent=2, ensure_ascii=False, allow_nan=False)
        args.out.parent.mkdir(parents=True, exist_ok=True)
        with args.out.open("w" if args.force else "x", encoding="utf-8") as f:
            f.write(content + "\n")
    except (ValueError, OSError, ImportError, TypeError) as exc:
        parser.error(str(exc))
    print("    Physics check            Mean     Passed")
    for r in report["results"]:
        print(f'G{r["gate"]}  {r["name"]:<22} {r["score"]:6.2f}     {r["passed"]}/{r["count"]}')
    print(f"Saved {args.out}. Open it in the MagBench results viewer.")


if __name__ == "__main__":
    main()
