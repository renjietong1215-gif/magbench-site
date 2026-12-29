# MagBench

[Leaderboard](https://renjietong1215-gif.github.io/magbench-site/#rank-summary) · [Summary CSV](docs/downloads/summary.csv) · [Physical metrics](PROTOCOL.md#dataset-a-film-tests) · [Test a model](https://renjietong1215-gif.github.io/magbench-site/#start) · [Download the evaluation kit](https://renjietong1215-gif.github.io/magbench-site/downloads/magbench-mb9-v1.zip) · [Protocol](PROTOCOL.md) · [Contribute](CONTRIBUTING.md)

MagBench compares predictions of magnetization dynamics. The [homepage](https://renjietong1215-gif.github.io/magbench-site/#home) lists AD, FLARE, FNO, U-Net, DPOT, CNO, NeuralMAG and MagneX on a 256 × 256 grid. The [table](https://renjietong1215-gif.github.io/magbench-site/#leaderboard) sorts by equivalent throughput in 60 seconds on a single NVIDIA H200, highest first. Select test-set angular error to rank measured results from lowest to highest.

- **Throughput** measures repeated predictions of the first test case through 10 ns. FNO and U-Net chain predictions across ten 1 ns windows and split the first at pulse shutoff. Each deterministic repeat counts as a field evaluation. FLARE draws independent noise for each phase. The count includes a fractional final batch. NeuralMAG and MagneX returned zero complete fields in the window. Their estimates use measured integration progress.
- **Angular error** averages the angle between predicted and reference spins over the Dataset A conditions measured for each method, each with five thermal references. The endpoint is 3.5 ns after pulse shutoff. All eight methods enter the ranking. NeuralMAG and MagneX use half-turn averaging and cover the first 12 distinct test conditions. The other six methods cover all 100. See the [measurement protocol](PROTOCOL.md#homepage-summary).

The [five thin-film tests](docs/downloads/film-all.csv) use the same eight checkpoints on a common panel of 12 held-out inputs at 256 × 256. Each tab ranks a separate error, lowest first. [Measurement definitions](PROTOCOL.md#dataset-a-film-tests) cover net magnetization, spin correlations, half-turn symmetry, thermal fluctuations and performance across temperatures.

The local evaluation kit supports six dimensions and a separate [128 × 32 pulse experiment](PROTOCOL.md#current-pulse). Its [reference weights](https://github.com/renjietong1215-gif/magbench-site/releases/tag/p2-v2) and JSON reports apply to those workloads.

## Run a benchmark

Use Python 3.10 or newer. From the unzipped `magbench-mb9-v1` folder or the repository root, run a CPU example with NumPy.

```sh
python -m pip install -r requirements.txt
python -m magbench examples/identity.py --dimension pulse --out identity-pulse.json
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
python -m magbench my_model.py --dimension pulse --name "My model" --out pulse.json
```

- `--dimension all` runs the original six dimensions. Choose `physics`, `texture`, `symmetry`, `thermal`, `generalization` or `cost` to run one. Texture, symmetry, generalization and cost use `film`. Thermal uses `spin`. The full suite requires `film`, `spin` and `wall`.
- Run `--dimension pulse` separately for the 128 × 32 film at 10 ns. It requires a film adapter that handles a localized current and a restart. The identity example only checks the interface.
- Use `--stochastic` with `physics` or `all` for 1,024 independent film restart paths per condition. This can be slow. Thermal requests always use 1,024 samples.
- Choose a new JSON output path for each run. Use `--force` to replace an existing report.

For Python use, install the evaluator with `python -m pip install .`. Call `magbench.evaluate(predict, system="wall")` for physics or `from magbench.suite import evaluate` followed by `evaluate(predict, dimension="all")` for the full suite.

## Time the 10 ns pulse

Each of the 1,024 predictions starts from the same film at 0 K and zero applied field, on a 128 × 32 grid with open boundaries. A square contact applies a current density of 1.5 × 10¹² A/m² for 0.5 ns. The evaluator normalizes the predicted directions, turns the current off and asks for another 9.5 ns. Each prediction returns the full 10 ns field. See the [pulse protocol](PROTOCOL.md#current-pulse) for the mask, materials and seeds.

**Standard Python adapter.** The `--dimension pulse` command above warms up with one prediction, then times one pass of 1,024 sequential predictions at batch size one. This can take a long time for numerical integrators. In the JSON report, `dimensions.pulse` contains total `seconds`, throughput in `fields_per_s` and the mean final x component `mean_mx`. Both runners also report vector RMS error and the number of endpoints with the reference sign of mean mₓ. For fields you already have, run `python tools/check_pulse.py outputs.npy` with a normalized `(N,3,32,128)` array.

**Batched CUDA adapter.** With CUDA-enabled PyTorch, use [the CUDA runner](tools/pulse_cuda.py) to measure three passes on one GPU. Save this interface check as `my_batch.py`, then replace the identity operation with a prediction for each row.

```python
def predict_batch(m0, *, params, time_ps, seeds):
    # Input and output are float32 CUDA tensors of shape (B, 3, 32, 128).
    return m0.clone()
```

```sh
python tools/pulse_cuda.py my_batch.py --batch 128 --streams 1 --out pulse-cuda.json
python tools/pulse_cuda.py my_batch.py --batch 128 --streams 2 --graph --out pulse-graph.json
```

Use the current CUDA stream and keep mutable buffers private to each stream. Stochastic models must generate independent draws from the supplied per-row seeds. Start with eager execution. Enable `--graph` for fixed-shape code that can run entirely on the GPU during replay. The runner reports the median total time and records all three timings in `pulse_info.pass_seconds`. Both local runners measure your own hardware and leave the published rankings unchanged.

## Run a fitted model

The optional [reference adapter](examples/reference.py) supports `fno`, `unet`, `flare`, `magnex`, `neuralmag` and `ad` with PyTorch 2.6 or newer. Start with one FNO film checkpoint.

```sh
python -m pip install "torch>=2.6"
python tools/fetch_weights.py fno film
MAGBENCH_MODEL=fno python -m magbench examples/reference.py --system film --name FNO --out fno-film.json
MAGBENCH_MODEL=fno python -m magbench examples/reference.py --dimension pulse --name FNO --out fno-pulse.json
```

For a full evaluation, fetch all three system checkpoints for the same model.

```sh
python tools/fetch_weights.py fno all
MAGBENCH_MODEL=fno python -m magbench examples/reference.py --dimension all --name FNO --out fno-all.json
```

The [downloader](tools/fetch_weights.py) checks each file's size and SHA-256 against the [manifest](docs/downloads/weights.json) and saves it under `weights/`. The adapter reads from that folder by default or from `MAGBENCH_WEIGHTS` if set. It uses CUDA when available and otherwise runs on CPU. The [FLARE runner](examples/flare.py) implements inference for the MagBench tensors independently. CNO and DPOT appear in the comparison without downloadable weights.

### Compare FLARE operators

The [single-GPU runner](tools/flare_pulse.py) checks all 1,024 outputs of every measured pass byte for byte against a fresh eager run at the same batch size. Random draws use the global request index. Each physical segment retains ten Heun steps and 20 network evaluations. On a machine with CUDA-enabled PyTorch, run the following commands.

```sh
python tools/fetch_weights.py flare film
python tools/flare_pulse.py --batch 128 --streams 2 --graph --variant reuse --out flare-reuse.json
python tools/flare_pulse.py --batch 128 --streams 4 --graph --variant fuse --out flare-fused.json
```

`reuse` shares conditioning projections between adjacent steps within a segment. `up` fuses nearest-neighbor upsampling and open-boundary padding. `fuse` also combines conditional modulation, SiLU and padding. The latter two use [custom CUDA kernels](examples/flare_mix.cu) and require `nvcc`. The `pack`, `packup` and `packfuse` variants combine linear projections as well. Different kernel choices can change numerical results. An output mismatch stops the run before a report is written.

## Interpret results

Choose **Load results** in [Get started](https://renjietong1215-gif.github.io/magbench-site/#start) or open [docs/index.html](docs/index.html) locally. Reports stay in the browser and leave all published ranks unchanged.

- **Compute** shows latency, throughput, memory use and field error. These are unranked diagnostics.
- **[Physical metrics](PROTOCOL.md#dataset-a-film-tests)** cover physics, spin texture, symmetry, thermal fluctuations and generalization. Rank methods within each dimension by selecting a metric. For each physics condition, the worst error-to-tolerance ratio `r` gives a score of `100 / (1 + r)`. A condition passes at `r ≤ 1`. See the [scoring rules](PROTOCOL.md#dataset-a-film-tests) for measurement precision and the handling of ties.

The local kit is an open self-test. Its inputs and numerical references are public. Report overlap with training or tuning data. Imported runs remain self-reported. See [how to submit a reproducible model](CONTRIBUTING.md) for code, checkpoint and license metadata.

## Methods

The leaderboards measure MagBench adaptations of the following methods. Training data, supervision and pretraining vary by method. The results describe these fitted models under the benchmark protocol.

- [FLARE](https://arxiv.org/abs/2609.34070v2) (arXiv preprint) · [NeuralMAG](https://www.nature.com/articles/s42256-024-00914-7) · [MagneX](https://doi.org/10.1109/TMAG.2026.3752386) · [AD](https://doi.org/10.1088/2632-2153/aebff4)
- [CNO](https://proceedings.neurips.cc/paper_files/paper/2024/hash/84e1b1ec17bb11c57234e96433022a9a-Abstract-Conference.html) · [DPOT](https://proceedings.mlr.press/v235/hao24d.html) · [FNO](https://openreview.net/forum?id=c8P9NQVtmnO) · [U-Net](https://doi.org/10.1007/978-3-319-24574-4_28)

## Verify and maintain

```sh
python -m unittest discover -s tests
python tools/check_model_card.py docs/downloads/model-card.json --adapter examples/rigid_wall.py --report docs/reports/rigid_wall.json
node tests/reports.cjs
node tests/leaderboard.cjs
node tests/summary.cjs
node tests/film.cjs
```

After updating the measured aggregates in `docs/summary.js`, run `node tests/summary.cjs --write-csv` to refresh the downloadable table. Node 18+ runs the viewer tests. Run `python tools/build_examples.py` to regenerate the physics controls and `python tools/build_kit.py` to rebuild the download. The static site uses relative URLs under `docs/` and works on GitHub Pages.

The bundled Inter typeface is distributed under the [SIL Open Font License](docs/assets/Inter-OFL.txt). Publications, third-party code, data and checkpoints retain their own terms.
