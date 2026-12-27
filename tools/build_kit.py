"""Create a deterministic download from explicitly named distribution files."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "downloads" / "magbench-mb9-v1.zip"
FILES = """
README.md CONTRIBUTING.md PROTOCOL.md requirements.txt pyproject.toml
magbench/__init__.py magbench/__main__.py magbench/core.py
magbench/film.py magbench/spin.py magbench/wall.py
magbench/texture.py magbench/generalization.py magbench/thermal.py magbench/suite.py
magbench/data/texture.npz magbench/data/generalization.npz magbench/data/thermal.npz
examples/reference.py examples/flare.py examples/flare_mix.cu tools/flare_pulse.py tests/test_flare_pulse.py
examples/magnex.py examples/neuralmag.py examples/ad.py
tools/fetch_weights.py tests/test_suite.py tests/test_pulse.py tests/test_pulse_cuda.py tests/test_check_pulse.py
tools/check_pulse.py tools/pulse_cuda.py magbench/pulse.py magbench/pulse_accuracy.py magbench/data/pulse.npz
docs/speed.js docs/downloads/speed.csv docs/downloads/pulse.npz tests/leaderboard.cjs
docs/summary.js docs/downloads/summary.csv docs/downloads/ad-local.csv tests/summary.cjs
docs/NOTICES.txt docs/checkpoints.js docs/methods.js docs/results.js docs/config.js
docs/scoring.js docs/dimensions.js docs/board.js docs/downloads/weights.json
docs/downloads/physics.csv docs/downloads/generalization.csv docs/downloads/cost.csv
docs/downloads/texture.csv docs/downloads/symmetry.csv docs/downloads/thermal.csv docs/downloads/all.csv
magbench/data/film.npz magbench/data/wall.npz
docs/metrics.js docs/interpret.js docs/film-inputs.js docs/explain.js
docs/.nojekyll docs/app.js docs/field.js docs/index.html docs/validate.js docs/style.css
docs/reports.js docs/assets/Inter-OFL.txt docs/assets/inter.woff2 docs/assets/mark.svg
docs/downloads/baselines.csv docs/downloads/model-card.json
tools/check_model_card.py tools/build_examples.py tools/build_kit.py
tests/__init__.py tests/test_magbench.py tests/reports.cjs
""".split()
for key in ("identity", "applied_field", "rigid_wall", "thermal_llg", "uniform_film"):
    FILES.extend([f"examples/{key}.py", f"docs/reports/{key}.json"])


def main():
    with ZipFile(OUT, mode="w") as z:
        for path in sorted(FILES):
            info = ZipInfo("magbench-mb9-v1/" + path)
            info.external_attr = 0o100644 << 16
            info.create_system = 3
            raw = (ROOT / path).read_bytes()
            z.writestr(info, raw, compress_type=ZIP_DEFLATED, compresslevel=9)
    digest = sha256(OUT.read_bytes()).hexdigest()
    OUT.with_suffix(".zip.sha256").write_text(f"{digest}  {OUT.name}\n", encoding="ascii")
    print(f"{len(FILES)} files, {OUT.stat().st_size} bytes, SHA-256 {digest}")


if __name__ == "__main__":
    main()
