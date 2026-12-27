# MagBench

[Speed](https://renjietong1215-gif.github.io/magbench-site/#rank-speed) · [Physical performance](https://renjietong1215-gif.github.io/magbench-site/#rank-quality) · [Test a model](https://renjietong1215-gif.github.io/magbench-site/#start) · [Download the evaluation kit](https://renjietong1215-gif.github.io/magbench-site/downloads/magbench-mb9-v1.zip) · [Protocol](PROTOCOL.md) · [Contribute](CONTRIBUTING.md)

MagBench evaluates magnetization dynamics from an initial spin field, material parameters and a prediction time. Compare eight fitted models on separate **speed** and **physical performance** leaderboards, or implement one Python function to test your model locally.

The [P2 v2 weights](https://github.com/renjietong1215-gif/magbench-site/releases/tag/p2-v2) accompany the current H200 measurements. We refitted FLARE and MagneX, retained the other six fits and remeasured all eight models. If you used the [previous kit](https://github.com/renjietong1215-gif/magbench-site/tree/a333f0ec44427d867d2ebb21ac0f1a57aca96853), keep those weights in a separate directory.

## Run a benchmark

Use Python 3.10 or newer. From the unzipped `magbench-mb9-v1` folder or the repository root, run a CPU example with NumPy.

```sh
python -m pip install -r requirements.txt
python -m magbench examples/identity.py --dimension all --out identity-all.json
```

**The CLI defaults to physics.** Omitting `--dimension` runs the nine MB9-v1 checks over 235 conditions. Use `--system` only with physics to restrict the run to one system.

| System | Physics checks | Conditions | CPU example |
| --- | --- | ---: | --- |
| `film` | Energy loss, precession, restart | 144 | [Uniform film](examples/uniform_film.py) |
| `spin` | Drift and diffusion, susceptibility, relaxation | 13 | [Thermal LLG](examples/thermal_llg.py) |
| `wall` | Edge canting, wall width, mobility | 78 | [Rigid wall](examples/rigid_wall.py) |

```sh
python -m magbench examples/identity.py --out physics.json
python -m magbench examples/thermal_llg.py --system spin --out spin.json
python -m magbench examples/applied_field.py --dimension texture --out texture.json
```

[Identity](examples/identity.py) returns the initial state. [Applied field](examples/applied_field.py) evolves independent spins under the external field alone. These and the three examples above require no trained weights. See the [baseline CSV](docs/downloads/baselines.csv) and [individual physics reports](docs/reports/).

## Connect a model

Copy `examples/identity.py` to `my_model.py` and replace the return statement with your inference code. Load weights once per system and reuse them across calls. Only run Python files you trust.

```python
import numpy as np

def predict(m0, *, system, params, time_ps, seed, samples):
    # Replace this identity predictor with your model.
    return np.broadcast_to(m0, (samples, *m0.shape))
```

The evaluator passes a NumPy array shaped `(3, H, W)` and requests `(samples, 3, H, W)`. Use the supplied seed and generate independent thermal draws. The [adapter contract](PROTOCOL.md#adapter) specifies units, coordinates, boundary conditions and sampling.

```sh
python -m magbench my_model.py --system wall --name "My model" --out wall.json
python -m magbench my_model.py --dimension all --name "My model" --out full.json
```

- Choose `--dimension physics`, `texture`, `symmetry`, `thermal`, `generalization`, `cost` or `all`. Texture, symmetry, generalization and cost use `film`. Thermal uses `spin`. The full suite requires `film`, `spin` and `wall`.
- Use `--stochastic` with `physics` or `all` for 1,024 independent film restart paths per condition. This can be slow. Thermal requests always use 1,024 samples.
- Choose a new JSON output path for each run. Use `--force` to replace an existing report.

For Python use, install the evaluator with `python -m pip install .`. Call `magbench.evaluate(predict, system="wall")` for physics or `from magbench.suite import evaluate` followed by `evaluate(predict, dimension="all")` for the full suite.

## Run a fitted model

The optional [reference adapter](examples/reference.py) supports `fno`, `unet`, `magnex`, `neuralmag` and `ad` with PyTorch 2.6 or newer. Start with one FNO film checkpoint.

```sh
python -m pip install "torch>=2.6"
python tools/fetch_weights.py fno film
MAGBENCH_MODEL=fno python -m magbench examples/reference.py --system film --name FNO --out fno-film.json
```

For a full evaluation, fetch all three system checkpoints for the same model.

```sh
python tools/fetch_weights.py fno all
MAGBENCH_MODEL=fno python -m magbench examples/reference.py --dimension all --name FNO --out fno-all.json
```

The [downloader](tools/fetch_weights.py) checks each file's size and SHA-256 against the [manifest](docs/downloads/weights.json) and saves it under `weights/`. The adapter reads from that folder by default or from `MAGBENCH_WEIGHTS` if set. It uses CUDA when available and otherwise runs on CPU. **FLARE downloads contain tensors only.** The kit does not include the FLARE network. CNO-FM and DPOT-Ti appear in the comparison without downloadable weights.

## Interpret results

Choose **Load results** on the [website](https://renjietong1215-gif.github.io/magbench-site/) or open [docs/index.html](docs/index.html) locally. Reports stay in the browser. Both leaderboards use the same eight fitted models and rank each scored measurement within that group. Local runs leave the rankings unchanged.

- **[Speed](https://renjietong1215-gif.github.io/magbench-site/#rank-speed)** opens by default. It gives equal weight to relative points for single-field latency and batch-48 throughput at a 5 ns prediction horizon on one NVIDIA H200. Select either column heading for its independent ranking. GPU memory and all 0.5 ns measurements appear only in the raw data and details. Local timings measure single-field latency on your hardware.
- **[Physical performance](https://renjietong1215-gif.github.io/magbench-site/#rank-quality)** combines physics, spin texture, symmetry, thermal fluctuations and generalization. For each physics condition, the worst error-to-tolerance ratio `r` gives a score of `100 / (1 + r)`. A condition passes at `r ≤ 1`. See the [scoring rules](PROTOCOL.md#leaderboard-scoring) for the five weights, metric groups and handling of ties.

This is an open self-test. Inputs and numerical references are public. Report overlap with training or tuning data. Imported runs remain self-reported. See [how to submit a reproducible model](CONTRIBUTING.md) for code, checkpoint and license metadata.

## Methods

The leaderboards measure MagBench adaptations of the following methods. Training data, supervision and pretraining vary by method. The results describe these fitted models under the benchmark protocol.

- [FLARE (arXiv preprint, v2)](https://arxiv.org/abs/2609.34070v2) · [NeuralMAG](https://www.nature.com/articles/s42256-024-00914-7) · [MagneX](https://doi.org/10.1109/TMAG.2026.3752386) · [Schaffer–Exl AD](https://doi.org/10.1088/2632-2153/aebff4)
- [CNO-FM](https://proceedings.neurips.cc/paper_files/paper/2024/hash/84e1b1ec17bb11c57234e96433022a9a-Abstract-Conference.html) · [DPOT-Ti](https://proceedings.mlr.press/v235/hao24d.html) · [FNO](https://openreview.net/forum?id=c8P9NQVtmnO) · [U-Net](https://doi.org/10.1007/978-3-319-24574-4_28)

## Verify and maintain

```sh
python -m unittest discover -s tests
python tools/check_model_card.py docs/downloads/model-card.json --adapter examples/rigid_wall.py --report docs/reports/rigid_wall.json
node tests/reports.cjs
```

Node 18+ is only needed for the viewer tests. Run `python tools/build_examples.py` to regenerate the physics controls and `python tools/build_kit.py` to rebuild the download. The static site uses relative URLs under `docs/` and works on GitHub Pages.

The bundled Inter typeface is distributed under the [SIL Open Font License](docs/assets/Inter-OFL.txt). Publications, third-party code, data and checkpoints retain their own terms.
