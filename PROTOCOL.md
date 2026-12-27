# MagBench evaluation protocol

`MagBench-P2-v1` measures six dimensions. Its physics component, `MB9-v1`, covers nine checks over 235 conditions. The CLI defaults to physics. Use `--dimension all` for all six dimensions or select `physics`, `texture`, `symmetry`, `thermal`, `generalization` or `cost`. Only physics accepts `--system`.

This is an **open self-test**. Anyone can inspect the inputs and reference quantities, so scores cannot establish performance on a blind holdout. Keep the same checkpoint and inference settings throughout each system. Predict each endpoint from the supplied physical inputs without consulting reference data. Disclose training or tuning overlap.

## Adapter

```python
def predict(m0, *, system, params, time_ps, seed, samples):
    # Return magnetization directions after time_ps from the supplied state.
    ...
```

```sh
python -m magbench examples/thermal_llg.py --system spin --out spin.json
python -m magbench my_model.py --dimension all --out result.json
```

The CLI records the model name and adapter SHA-256. Physics alone produces an `MB9-v1` report with `results` and `cases`. All other selections produce a `MagBench-P2-v1` report with the requested entries under `dimensions`. A full run embeds the complete physics report at `dimensions.physics`. The [model setup guide](README.md#run-a-fitted-model) covers optional reference checkpoints.

`m0` is a NumPy float64 array of shape `(3, H, W)`, indexed by Cartesian component (x, y, z), y row and x column. One cell spans the thickness. Return a real array of shape `(samples, 3, H, W)`. For one sample, `(3, H, W)` also works. The evaluator normalizes each vector and rejects invalid shapes, nonfinite norms and norms below 10⁻¹². Time is in **picoseconds**. The `params` dictionary uses SI units.

| Key | Physical meaning |
|---|---|
| `B_T`, `cell_m` | Applied field (T) and cell dimensions (m), both in x, y, z order |
| `alpha`, `gamma_rad_s_T` | Gilbert damping and positive gyromagnetic ratio (rad s⁻¹ T⁻¹). The precession term is $-\gamma\, m\times B_{\rm eff}/(1+\alpha^2)$. |
| `Ms_A_m`, `A_J_m` | Saturation magnetization (A/m) and exchange stiffness (J/m) |
| `Ku_J_m3`, `anisotropy_axis` | Uniaxial anisotropy (J/m³) and easy-axis unit vector |
| `D_J_m2` | Interfacial Dzyaloshinskii–Moriya interaction (DMI) coefficient (J/m²) |
| `temperature_K`, `moment_J_T` | Temperature (K) and, for `spin` only, magnetic moment (J/T) |
| `periodic_y`, `shape_compensated` | Periodic y boundary for walls. For a shape-compensated single spin, omit the demagnetizing field. |

Use a local random generator initialized with the supplied integer seed. Draw independent samples within a call. The evaluator controls pairing across calls. Indices below start at zero.

| System | H × W | Requests and seeds |
|---|---:|---|
| `film` | 32 × 128 | One sample per call. For G1–G3 condition $j$, base seed $60339918+4096j$ couples times and damping settings. With `--stochastic`, G3 uses 1,024 paths with seed offsets $3k,3k+1,3k+2$ for direct, first half and second half. |
| `spin` | 1 × 1 | 33 independent requests, seeds 40000–40032. Each returns $K=1024$ endpoints, regardless of the film setting. |
| `wall` | 32 × 128 | One sample per call. Seed $60324419+i$ pairs every field and time for material and polarity combination $i$. |

## Physics

For each condition, divide each error by its tolerance and take the largest ratio $r$. The score is $100/(1+r)$. A condition passes when $r\leq1$. A missing wall feature scores zero and stays in the denominator. Each check reports the mean score and the number passed separately. Only the nine mean scores enter the [leaderboard calculation](#leaderboard-scoring). A star denotes a reference value.

### G1–G3 · Open film at 0 K

Each check covers 24 material settings with both initial tilt signs. The film extends 500 nm along x with open boundaries. Measure exchange, demagnetizing and Zeeman energies in units of $\mu_0 M_s^2 V$. Query 5, 50, 250 and 500 ps from the same initial field. Use the first draw for point measurements.

- **G1 · Energy loss.** Starting at 0 ps, let $d_j=e_{j-1}-e_j$. Require $\sum_j |d_j-d_j^\ast|/\sum_j d_j^\ast\leq0.10$ and a maximum energy rise no larger than 0.001.
- **G2 · Precession.** Set damping to zero. Project the 5 and 50 ps changes onto $-m_0\times B_{\rm eff}(m_0)$ divided by its spatial RMS, then average over cells. Limit the relative Euclidean error of the two projections to 10% and maximum absolute energy drift from 0 ps to 0.001.
- **G3 · Restart.** Measure $q=1-\langle m_0\cdot m\rangle$ at 250 ps, directly at 500 ps ($a$), and after restarting from the normalized 250 ps prediction for another 250 ps ($b$). Limit relative midpoint error, the RMS error of each endpoint relative to its own reference, and $|(\bar a-\bar b)-(a^\ast-b^\ast)|/a^\ast$ to 10% each.

### G4–G6 · Thermal single spin

- **G4 · Drift and diffusion (6 conditions).** From +y, use $u=(m_x,m_z)$ at 25, 50 and 100 fs. Average $\bar u/t$ with weights 1, 2, 4 and $\mathrm{tr}(\widehat{\mathrm{Cov}}(u))/(4t)$ with equal weights. With $g=\gamma/(1+\alpha^2)$ in ps⁻¹ T⁻¹, the targets are $g(-B_z+\alpha B_x, B_x+\alpha B_z)$ and $g\alpha k_B T/\mu$, where $\mu$ is the magnetic moment. Relative tolerances are 20% and 10%, respectively.
- **G5 · Susceptibility (1 condition).** From +x at 150 K, sample $z=m_z$ at 250 ps with reduced fields $-b,0,b$ and $b=0.2$. Check zero-field mean and unbiased variance against 0 and $1/3$, central slope against $c=(\coth b-1/b)/b$, and slope minus variance against $c-1/3$. Tolerances are three analytical standard errors (approximately 0.05413, 0.02798, 0.19060 and 0.19265, respectively).
- **G6 · Relaxation (6 conditions).** At zero field, use barriers of 6, 7 and 8 times the thermal energy and times of 500 and 1,000 ps. Compare each pole’s signed mean $\pm\bar m_z$ with Brown’s axial solution from +z. Both errors must be within $3\sqrt{(\langle z^2\rangle-\langle z\rangle^2)/K}$. These per-component scales give no joint confidence guarantee.

### G7–G9 · Straight domain wall

The interfacial DMI contributes $2D(\partial_x m_z,0,-\partial_x m_x)/M_s$ in tesla for a y-invariant wall. Average the normalized field over periodic y and renormalize each resulting direction. Let $p$ denote the initial right-domain polarity. Measure the first two observables at 1 ns with zero field.

- **G7 · Edge canting (24 conditions).** With nonzero DMI, extrapolate $m_x$ at each edge using weights 1.5 and −0.5 from the outside in. Multiply by the local sign of $m_z$ and negate the right edge. Maximum absolute error across both edges is limited to 0.02.
- **G8 · Width (30 conditions).** Include six zero-DMI controls. Width is the reciprocal positive slope of $\mathrm{atanh}(p m_z)$ versus x. Fit at least five points within 32 nm of the centre with $|m_z|<0.88$. Relative tolerance is 10%.
- **G9 · Mobility (24 conditions).** Track the interpolated zero crossing from 0.5 to 1 ns at ±3 mT. For displacements $d_+,d_-$ in nm, compare $-p(d_+-d_-)/(0.006\times0.5)$ in m/(s T) with the reference at 10% relative tolerance. G8 and each G9 position require a unique crossing and $p m_z$ below −0.75 at left and above 0.75 at right.

## Spin texture

At 500 ps, compare 24 film settings across 13 transverse fields from −6 to +6 mT in 1 mT steps. Each setting and field has two opposite local tilts and two mirror orientations. The four calls share seed $741294+13i+j$ for setting $i$ and field index $j$. A full run reuses all 1,248 predictions for symmetry.

For each orientation let $d=m_+-m_-$ be the final field for the positive tilt minus that for the negative tilt. Take the RMS of the vector length over film cells, then average over the 624 pairs.

| Output | Mean over pairs |
|---|---|
| `mean_error` | RMS of $d-d^\ast$ |
| `zero_response` | RMS of $d^\ast$, the error when the model ignores the tilt |
| `excess` | `mean_error` minus `zero_response` |
| `amplitude` | RMS of $d$ |

## Symmetry

Reflect the film across $x=0$ by reversing the x columns. Magnetization and field are axial vectors, so their y and z components also change sign. The `mirror` error is the mean spatial RMS difference between each original prediction and the reflected-back prediction for the same tilt.

For each orientation, subtract the negative-tilt energy from the positive-tilt energy in G1 units. A reference pair is stable if the sign agrees across orientations and two integration steps. In each orientation the reference gap $g$ must satisfy $|g|>\max(10^{-6},2|g-g_{\mathrm{fine}}|)$. This leaves 304 of 312 pairs.

Predicted gaps must exceed $10^{-6}$ in absolute value in both orientations to count as `resolved`. Among resolved pairs, `both`, `one` and `neither` count correct signs in two, one and zero orientations. Set `unresolved = 304 − resolved` and `coverage = resolved / 304`. The two accuracies `dual_accuracy = both / resolved` and `mean_accuracy = (2 × both + one) / (2 × resolved)` are null when no pair is resolved.

## Thermal fluctuations

Use the 33 requests from G4–G6, each with $N=1024$ predicted and 1,024 independent numerical reference directions. A full run reuses the physics draws. Brackets below average equally over requests.

- **Energy distance.** Use Euclidean chord lengths between unit spins. Let $C$ be the mean over all prediction–reference pairs and $W_X,W_Y$ the respective within-sample means excluding self-pairs. The report gives `C` and `WX` averaged over requests, plus `energy_x1000` equal to $1000\langle 2C-W_X-W_Y\rangle$.
- **Longitudinal distribution.** Let $p(z),q(z)$ be the empirical cumulative distributions of predicted and reference $m_z$, and $v(p)=p(1-p)/(N-1)$. Then `Iz_x1000` is $1000\langle\int_{-1}^{1}[(p-q)^2-v(p)-v(q)]\,dz\rangle$. Both corrected distance estimates can be slightly negative at finite sample size.
- **Probability error.** For $K=1,4,8,1024$, `K1_pp` through `K1024_pp` measure RMS error in percentage points for uniform thresholds on $[-1,1]$. Average exactly over size-$K$ subsets of predictions drawn without replacement, keeping the empirical target fixed. The result is $100\sqrt{\langle\frac12\int_{-1}^{1}[(p-q)^2+(N-K)v(p)/K]\,dz\rangle}$.

## Generalization

At 500 ps, pair each of 96 base film inputs (eight devices × twelve drives) with seven changes. Seed $128\times810251+j$ couples input $j$ across all eight settings.

| Key | Change |
|---|---|
| `drive` | Shift $B_x$ by −32 mT |
| `Ms` | Set $M_s$ to 900 kA/m |
| `damping` | Set $\alpha$ to 0.030 |
| `width` | Set film width to 160 nm |
| `thickness` | Set thickness to 4 nm |
| `wall` | Initialize a 180° wall in the film |
| `joint` | Combine 900 kA/m with 160 nm width |

Normalize each spin and store predictions as float32 before computing differences in float64. Let $\|u\|$ denote the RMS vector length pooled over all 96 inputs and all film sites. Each `_E` is $\|m-m^\ast\|$. For each change, subtract the base field to obtain $\Delta m$ and $\Delta m^\ast$. Each `_R` is $100(1-\|\Delta m-\Delta m^\ast\|/\|\Delta m^\ast\|)$. Repeating the base prediction gives zero response score. A negative value indicates a larger response error than repeating the base prediction.

## Compute cost

The local evaluator times single-field film calls using the generalization base inputs and seeds. After three warm-ups at each horizon, report median elapsed milliseconds for 96 inputs at 500 ps (`500ps_L1_ms`) and a fixed subset of 20 at 5,000 ps (`5000ps_L1_ms`). This includes the adapter, transfers, output checks, normalization and conversion to float32. `E_B1` is the pooled field error of the timed 500 ps predictions. At 5,000 ps only cost is measured.

The benchmark uses a single NVIDIA H200 in eager mode. At both horizons it measures single-field latency, median throughput in fields/s over ten passes of 96 fields in batches of 48, and peak PyTorch reserved GPU memory in MiB including cache at batch sizes 1 and 48. Local timing depends on hardware. Local reports omit batch throughput and GPU memory.

## Leaderboard scoring

Both leaderboards use a fixed cohort of [eight fitted models](README.md#methods). The [scoring code](docs/scoring.js) converts each scored measurement into relative points. Local reports and CPU controls leave both rankings unchanged.

1. Round raw values using JavaScript `toFixed` before comparing. Use integer counts, two decimal places for G1–G9, R, milliseconds, fields/s and percentage points, and five for the remaining scored values.
2. Assign places from 1 to 8. Tied values share the average of the places they occupy. A place $p$ earns $100(8-p)/7$ points. For example, two models tied for first each receive place 1.5 and approximately 92.86 points.
3. Calculate each leaderboard score from unrounded points as described below. Rank scores in descending order at two decimal places. Equal displayed scores share a rank and the next rank skips the occupied places, as in 1, 1, 3.

### Speed

The [default leaderboard](https://renjietong1215-gif.github.io/magbench-site/#rank-speed) uses only the 5 ns prediction horizon. The speed score is the arithmetic mean of the relative points for these two measurements.

| Measurement | Metric | Preferred direction | Weight |
|---|---|---|---:|
| Single-field latency | `5000ps_L1_ms` | Lower milliseconds | 50% |
| Batch-48 throughput | `5000ps_Q48_fields_per_s` | Higher fields/s | 50% |

Select either column heading to view the independent ranking for that measurement. All 0.5 ns measurements and GPU memory at both horizons are shown only in the raw data and details. They carry no ranking weight.

### Physical performance

The [physical performance leaderboard](https://renjietong1215-gif.github.io/magbench-site/#rank-quality) uses five dimensions. Average relative points equally within each group, then average the groups equally within each dimension. For example, the four probability errors together account for one-third of the thermal score. Arrows indicate which values rank higher.

| Dimension | Weight | Equally weighted groups |
|---|---:|---|
| Physics | 33.325% | Nine check means G1–G9 ↑ |
| Spin texture | 16.675% | `mean_error` ↓ |
| Symmetry | 11.100% | `mirror` ↓ · `both` ↑ |
| Thermal fluctuations | 16.675% | `energy_x1000` ↓ · `Iz_x1000` ↓ · four probability errors ↓ |
| Generalization | 22.225% | Seven changed-field errors E ↓ · seven response scores R ↑ |

Normalize the five weights to sum to 100% and calculate the weighted mean of the five unrounded dimension scores. The table gives the launch weights. Pass counts, `base_E` and other unlisted metrics are diagnostics. Inspect raw errors and pass counts to judge whether a model meets a physical tolerance.

## Reference data

MagBench generated the physics targets for films and walls by integrating magnetization dynamics with fourth-order Runge–Kutta steps of 0.125 ps and 0.08 ps, respectively. [The spin module](magbench/spin.py) computes the G4–G6 targets directly, using Legendre orders 0–48 for the Brown moments. Tolerances are benchmark conventions.

The [data package](magbench/data/) includes physical inputs, kernels and numerical readouts. It also provides MagBench-generated tilt differences and energy gaps, independent RK4 thermal endpoint directions stored as angles, and RK4 terminal fields for the generalization panel. Model checkpoints are downloaded separately.

Physical background includes [micromagnetic equations](https://doi.org/10.1140/epjb/e2019-90599-6), [thermal rotation](https://doi.org/10.1103/PhysRev.130.1677), [DMI boundary conditions](https://doi.org/10.1103/PhysRevB.88.184422) and [field-driven wall motion](https://doi.org/10.1209/0295-5075/100/57002).
