"""Rebuild the comparison table and example reports from the adapters."""
import csv
import json
from pathlib import Path
import subprocess
import sys

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
EXAMPLES = [
    ("identity", "Identity", "all"), ("applied_field", "Applied field", "all"),
    ("uniform_film", "Uniform film", "film"), ("thermal_llg", "Thermal LLG", "spin"),
    ("rigid_wall", "Rigid wall", "wall")
]


def main():
    (DOCS / "reports").mkdir(exist_ok=True)
    reports = []
    with (DOCS / "downloads" / "baselines.csv").open("w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["protocol", "model", "system", "gate", "task", "mean_score", "passed", "conditions"])
        for adapter, name, system in EXAMPLES:
            out = DOCS / "reports" / f"{adapter}.json"
            subprocess.run([sys.executable, "-m", "magbench", f"examples/{adapter}.py",
                            "--name", name, "--system", system, "--out", str(out), "--force"],
                           check=True, cwd=ROOT)
            report = json.loads(out.read_text(encoding="utf-8"))
            for r in report["results"]:
                writer.writerow([report["protocol"], name, r["system"], f'G{r["gate"]}', r["name"],
                                 r["score"], r["passed"], r["count"]])
            reports.append({**report, "file": adapter})
    with np.load(ROOT / "magbench/data/film.npz", allow_pickle=False) as panel:
        configs = [[round(b*1e3, 5), round(ms/1000, 4), round(a*1e12, 6),
                    float(alpha), round(cell[1]*32e9, 3), round(cell[2]*1e9, 3)]
                   for b, ms, a, alpha, cell in zip(
                       *(panel[key] for key in ("Bx_T", "Ms_A_m", "A_J_m", "alpha", "cell_m")), strict=True)]
    (DOCS / "film-inputs.js").write_text("const filmInputs = " + json.dumps(configs) + ";\n", encoding="utf-8")
    raw = json.dumps(reports, separators=(",", ":"), allow_nan=False)
    (DOCS / "reports.js").write_text(f"window.baselines = {raw};\n", encoding="utf-8")


if __name__ == "__main__":
    main()
