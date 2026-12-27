# MagBench

[Interactive leaderboard](https://renjietong1215-gif.github.io/magbench-site/) · [Test a model](https://renjietong1215-gif.github.io/magbench-site/#start) · [Download the evaluation kit](https://renjietong1215-gif.github.io/magbench-site/downloads/magbench-mb9-v1.zip) · [Protocol](PROTOCOL.md) · [Contribute](CONTRIBUTING.md)

MagBench evaluates magnetization dynamics from an initial spin field, material parameters and a prediction time. MB9-v1 includes **nine physics checks and 235 conditions**. Each system can run independently.

| System | Checks | Conditions | Example |
| --- | --- | ---: | --- |
| `film` | Energy loss, precession, restart | 144 | [Uniform film](examples/uniform_film.py) |
| `spin` | Drift and diffusion, susceptibility, relaxation | 13 | [Thermal LLG](examples/thermal_llg.py) |
| `wall` | Edge canting, wall width, mobility | 78 | [Rigid wall](examples/rigid_wall.py) |

## Run a benchmark

Use Python 3.10 or newer. From the unzipped kit or cloned repository, run the following in a terminal.

```sh
python -m pip install -r requirements.txt
python -m magbench examples/identity.py --out identity.json
python -m magbench examples/thermal_llg.py --system spin --out spin.json
```

All five example predictors run on a CPU without trained weights. [Identity](examples/identity.py) returns the initial state. [Applied field](examples/applied_field.py) evolves independent spins under the external field alone. The three system-specific examples use the approximations in the table. The [baseline CSV](docs/downloads/baselines.csv) and [per-condition reports](docs/reports/) come from running these adapters with the included evaluator.

Choose **Load results** on the [website](https://renjietong1215-gif.github.io/magbench-site/) or open [docs/index.html](docs/index.html) in a browser from the unzipped kit. The viewer checks the report against the protocol and compares it locally. It sends no files to a server. Reloading clears imported reports.

## Connect a model

Copy `examples/identity.py` to `my_model.py` and replace the return statement with your model call. Load weights once at module scope. Only run Python files you trust.

```python
import numpy as np

def predict(m0, *, system, params, time_ps, seed, samples):
    # Replace this identity predictor with your inference code.
    return np.broadcast_to(m0, (samples, *m0.shape))
```

The evaluator passes a NumPy array shaped `(3, H, W)` and requests `(samples, 3, H, W)`. Use the supplied seed and generate independent thermal draws. See the [parameter dictionary](PROTOCOL.md#adapter) for units, coordinates and boundary conditions.

```sh
python -m magbench my_model.py --system wall --name "My model" --out wall.json
```

Use `--system all` for all three systems. Use `--stochastic` for stochastic film models. That option requests 1,024 paths per film condition and can be substantially slower. Thermal checks always request 1,024 samples. Use a new output path for each run.

You can also call `magbench.evaluate(predict, name="My model", system="wall")` from Python. To make the package available outside the repository, install it with `python -m pip install .`.

## Interpret results

For each condition, take the maximum error divided by its corresponding tolerance, `r`. The score is `100 / (1 + r)`. A condition passes at `r ≤ 1`. Compare mean score and pass count within each task. An unmeasured task stays blank. There is no overall rank.

This is an open self-test. MagBench provides its own physical inputs, numerical kernels and scalar reference quantities. Scores measure performance on these conditions. Report any overlap with training or tuning data. Imported runs remain self-reported. See [how to submit a reproducible model](CONTRIBUTING.md) for code, checkpoint and license metadata.

## Verify and maintain

```sh
python -m unittest discover -s tests
python tools/check_model_card.py docs/downloads/model-card.json --adapter examples/rigid_wall.py --report docs/reports/rigid_wall.json
node tests/reports.cjs
```

Node 18+ is only used for the viewer tests. To regenerate the published comparison and kit from the repository, run `python tools/build_examples.py` followed by `python tools/build_kit.py`. The static site uses relative URLs under `docs/` and works on GitHub Pages.

The bundled Inter typeface is distributed under the [SIL Open Font License](docs/assets/Inter-OFL.txt). Publications, third-party code, data and checkpoints retain their own terms.
