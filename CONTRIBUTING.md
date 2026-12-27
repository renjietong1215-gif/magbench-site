# Contribute a model to MagBench

Start with one system your model supports. Run the [MB9-v1 protocol](PROTOCOL.md) locally, then open a pull request with the adapter, model card, environment and complete JSON report. Loading a report in the website adds it to your browser session only.

## Try a complete submission

The [model card template](docs/downloads/model-card.json) describes the [rigid wall example](examples/rigid_wall.py). You can reproduce this example on a CPU using Python 3.10 or later. Run these commands from the repository root.

```sh
python -m pip install -r requirements.txt
python -m magbench examples/rigid_wall.py --system wall --name "Rigid wall" --out runs/rigid_wall.json
python tools/check_model_card.py docs/downloads/model-card.json --adapter examples/rigid_wall.py --report runs/rigid_wall.json
```

Compare your output with the [example report](docs/reports/rigid_wall.json). For a second run, choose a fresh output filename. Use `--force` only to replace a report you intended to overwrite.

## Connect your adapter

Implement `predict(m0, *, system, params, time_ps, seed, samples)`. Supply a real array with shape `(samples, 3, H, W)`. The [adapter specification](PROTOCOL.md#adapter) covers units, shapes and paired seeds. Review unfamiliar Python code before running it.

| CLI option | Required coverage |
| --- | --- |
| `--system film` | G1–G3, 144 conditions. Add `--stochastic` for stochastic film predictors. |
| `--system spin` | G4–G6, 13 conditions. Every thermal request asks for 1,024 samples. |
| `--system wall` | G7–G9, 78 conditions. Use the supplied seed for each request. |
| `--system all` | All 235 conditions. Use one fixed configuration per system. |

For two systems, run each separately and supply one card per report. Keep settings and checkpoints fixed within a system. Predict from the supplied physics and your model. Never use reference readouts, cached test answers or case-specific parameter tuning. Report any overlap between development data and these public conditions. MB9-v1 is an open self-test, so the scores alone cannot demonstrate blind generalization.

## Prepare the card

Copy the template and replace the example details. Use public links that a reviewer can open without your account or a temporary token.

| Fields | What to include |
| --- | --- |
| `protocol`, `model`, `systems`, `film_sampling`, `adapter_sha256` | Copy these directly from the CLI JSON. Retain `film_sampling` even for spin and wall runs. |
| `adapter`, `code_url`, `code_version` | Give the adapter path from the repository root, a public source link and the exact commit or release. A self-contained file can use `sha256:` followed by its adapter digest. Pin imported model code separately. |
| `weights` | Use `[]` for a model without checkpoints. Otherwise list one object per required file, each with `url`, `version`, `sha256` and `license`. Give the public download page, immutable revision, 64 hexadecimal digits for the file and its applicable license or terms. Identify which system uses each file and explain how to obtain it. |
| `training_data`, `method`, `limitations` | Describe training and pretraining sources, adaptations, assumptions and known limitations. Cite the data release and terms when applicable. For an analytical model, explain how you obtain the prediction without training. |
| `environment`, `command`, `result_url` | Record exact software versions, device, precision, evaluation command and link to the full report. Include setup instructions for any extra packages or model files. |
| `sources` | List objects with `citation` and `url` for relevant publications, code and data. Mark preprints and versions. An original implementation can cite its own public source. Identify the permissions for each artifact separately. |

Compute the SHA-256 of a checkpoint on disk with this Python command, replacing `weights.bin` with its filename.

```python
import hashlib

digest = hashlib.sha256()
with open("weights.bin", "rb") as checkpoint:
    for chunk in iter(lambda: checkpoint.read(1024 * 1024), b""):
        digest.update(chunk)
print(digest.hexdigest())
```

## Open a pull request

1. Put the adapter, environment instructions, card and unedited CLI report together, for example under `submissions/my-model/`. Choose a report name such as `wall.json`. Link the exact files in your public fork or versioned release.
2. Run the checker against your own files. Adapt the paths to your submission.

   ```sh
   python tools/check_model_card.py submissions/my-model/model-card.json --adapter submissions/my-model/adapter.py --report submissions/my-model/wall.json
   ```

3. Describe what you tested and how another person can repeat it. Share only material you can distribute. Keep checkpoint binaries, credentials, private paths and training archives out of the pull request. Document any access restrictions.

The checker uses only the Python standard library. With the card alone it checks metadata. The optional file arguments check the adapter digest, report identity and condition counts. It never downloads assets, runs model code, verifies licenses or certifies scores. Label submissions as self-reported until someone reproduces them independently. Keep published paper results separate from MB9-v1 runs.
