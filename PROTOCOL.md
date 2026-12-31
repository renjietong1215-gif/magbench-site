# MagBench evaluation protocol

## Homepage summary

The [leaderboard](https://renjietong1215-gif.github.io/magbench-site/#rank-summary) compares AD, FLARE, FNO, U-Net, DPOT, CNO, NeuralMAG and MagneX on a 256 × 256 grid. The default order puts the highest equivalent throughput first. Select angular error to put the lowest error first. Missing measurements receive no rank in that column. [Download the summary CSV](docs/downloads/summary.csv).

**Grid and precision.** Each method receives the full 256 × 256 magnetization and current map and returns a field on that grid. FNO, U-Net and DPOT were fine-tuned on the 256 × 256 training split of Dataset A. Their checkpoints were selected by mean angular error on the separate validation split. FNO applies conjugate symmetry at the real inverse transform. DPOT keeps 8 × 8 patches and interpolates only the positional embedding to a 32 × 32 token grid. Its ten-frame history continues across pulse shutoff. CNO uses weights trained at 128 × 128 and doubles the spatial sizes at every level while keeping the filters and sampling ratios fixed. Neither operator resizes the input or output fields. The test uses FP64 for AD, FNO, U-Net, DPOT and CNO, FP32 for NeuralMAG and MagneX, and FP16/FP32 mixed precision for FLARE. TF32 is disabled.

**FNO and U-Net.** Each model advances on an absolute 1 ns grid. Also split the first interval at the specified current shutoff. Apply the spatial current map only during the pulse, normalize each predicted magnetization vector and pass the predicted field to the next interval. The 10 ns workload takes 11 network calls with a single final field transfer. The test ends at the recorded time, requiring five or six calls. Both methods are deterministic. Repeating a condition measures field evaluations and does not provide independent thermal draws.

These checkpoints were trained with a 3.5 ns relaxation target. As a control, one prediction per physical phase with the same weights gave 38,812.22 field equivalents and 24.08% test error for FNO, and 12,150.75 and 18.52% for U-Net. The longer relaxation in this two-call timing control requires extrapolation. The homepage ranks the chained predictions.

**AD.** AD takes the signed current amplitude and the spatial current map separately. The map is projected onto a 14 × 14 latent grid. Each physical cell shares its area equally among the overlapping receptive fields that cover it. The quadratic energy term uses the resulting areas as weights and extends the latent field by replicating its edge values, so the outer ring contributes to the energy.

We trained AD from random initialization on the Dataset A training split, first on five-frame windows and then on continuous trajectories through pulse shutoff. At each stage we selected the checkpoint with the lowest validation mean angular error. At inference, AD evolves one latent state through the pulse and relaxation phases using adaptive Tsit5 integration in FP64. The relative and absolute tolerances are 10⁻⁷ and 10⁻⁹.

A [separate local pulse check](docs/downloads/ad-local.csv) uses the same AD weights on 12 conditions sharing one initial magnetization field and four drive sites. Each condition has one prediction and 300 MuMax3 references per readout. The mean angular error was 29.49° at pulse shutoff and 32.54° after 3.5 ns of relaxation. These results are excluded from the homepage ranking.

**FLARE.** The frozen velocity network uses FP16 autocast with FP32 state, noise, normalization statistics, integration and field delivery. The sampler uses two independent noise streams per trajectory and seven second-order Ralston steps per phase, giving 28 velocity evaluations. A fused kernel combines group normalization, conditioning, activation and open-boundary padding. CUDA Graph replay refreshes both noise inputs for every batch. Sampler selection used the validation split. The maximum allowed increase in final angular error was 0.10° relative to the FP32 Heun reference. At both phase boundaries, comparisons with the mixed-precision ten-step Heun control used the same seeds. The limits were 5% relative change in mean within-condition sample separation, 3° mean paired angular difference and at most five sign changes of the spatial mean of $m_z$ in 500 draws. Among eligible samplers, the one with the fewest velocity evaluations was selected before testing. The two phase durations are physical times. Solver steps integrate the flow parameter within each phase.

**Equivalent throughput in 60 seconds.** Each run uses a single NVIDIA H200. After warm-up, repeat the first Dataset A test case from the same initial field with the same current pulse. Continue with the current off until 10 ns total and return the full terminal field to host memory. Transfers and synchronization are timed. Count all fields delivered within 60 seconds. For methods trained with 3.5 ns of relaxation, the timing workload extends past that interval. The separate angular error does not measure accuracy at 10 ns. For a batch of size $B$ spanning the cutoff, add $B(60-t_0)/(t_1-t_0)$ field equivalents, where $t_0$ and $t_1$ are its start and finish times in seconds from the start of timing.

NeuralMAG and MagneX delivered zero complete fields by the cutoff. For each, poll integration progress every 16 steps. If the observations bracketing 60 seconds give completed fractions $f_0$ and $f_1$ of a 10 ns trajectory, estimate the work completed across the batch as $32(f_0+f_1)/2$ field equivalents.

**Test-set angular error.** For each of 100 Dataset A conditions, apply the specified 0.2–1 ns pulse and evaluate the field 3.5 ns after switch-off. Each condition has five thermal reference fields. For each condition AD, FNO, U-Net, DPOT and CNO each produce one prediction, and FLARE produces five. Pair every prediction with every reference, giving five pairs per deterministic method and 25 for FLARE.

Normalize both vectors at every cell, clamp their dot product to $[-1,1]$ and take its arccosine in degrees. Average the angles over cells and pairs within each condition, then give each condition measured for that method equal weight. The percentage is the mean angle divided by 180° and multiplied by 100. Rank all measured means from lowest to highest. Six methods cover all 100 conditions. NeuralMAG and MagneX cover the first 12 distinct test inputs. A single-pulse field RMS or sign check cannot supply this metric.

**Half-turn averaging.** NeuralMAG and MagneX each predict one trajectory on each of the first 12 distinct Dataset A test inputs for the homepage angle. Each prediction is compared with the five references at that input. Both solvers evaluate the demagnetizing field twice per RK4 stage, once on the given spin field and once after a 180° rotation about the film normal. They rotate the second field back before averaging. This imposes half-turn covariance on the operator. At 0.1 ps per step, a complete 10 ns trajectory would require 800,000 network calls. The 60 s timer includes these evaluations. NeuralMAG uses deterministic cuDNN kernels and the spatial axis order expected by its field operator. MagneX enforces Hermitian symmetry on the real inverse transform. Both delivered zero full 10 ns fields. The respective midpoint estimates are 0.21248 and 0.24832 field equivalents per 60 seconds. The homepage CSV reports coverage per method. The two 12-case means cannot establish the full-test error.

## Paper results

The [nine tests](docs/downloads/physical-nine.csv) cover seven methods plus two controls. The rectangular film, single spin and wall have separate system-specific checkpoints. Both field models apply the half-turn average at each field refresh. Their single-spin response is diagonal and unchanged under this rotation. The table gives mean soft scores and counts within the original tolerances. The local evaluation kit retains its separately versioned results.

[Local pulses](docs/downloads/local-film.csv) use a shared initial film at 150 K. Each of the 12 inputs has 300 paired reference trajectories. NeuralMAG uses 20 thermal paths per input and MagneX uses 20. FLARE uses 1,024 and each deterministic method uses one prediction. The Q, mean magnetization and wall columns compare conditional means at shutoff, after relaxation and for absolute changes along a path. Angles are in degrees and wall densities in inverse micrometers. Local errors concern the driven square. The sign counts refer to the two readouts. The joint and marginal scores use relaxed films. The probability errors average 80 events selected after outcome inspection, in percentage points. [Pulse rotation](docs/downloads/pulse-rotation.csv) measures paired discrepancies at shutoff on the same 12 distinct initial states as the film tabs. It uses a separate run with one rotated pair per input. In the paper, FLARE uses ten single-precision Heun steps per phase. The homepage and the five film tabs use the same weights with seven mixed-precision Ralston steps per phase. The rotation test reads out only the driven phase. Stochastic draws and batch sizes may also differ between the runs. The interval resamples the 12 inputs.

[Figure 3d](docs/downloads/local-fig3d.csv) reports event probability RMSE in percentage points for sample budgets from 1 to 256 per input. For AD, CNO-FM, DPOT-Ti, FNO and U-Net, the same input always yields one prediction. The dashed lines show its error at each budget. These rows have `kind=fixed_point` and `unique_draws=1` throughout. Solid curves end at 256 or the measured sample count, whichever is smaller.

[Sampling uncertainty](docs/downloads/local-distribution.csv) includes the full measured pools and reports each deterministic method once. The 80 events were selected after inspecting outcomes. For each input, the reference frequencies stay fixed at their values in 300 MuMax3 paths. The RMSE averages squared error over all subsets of the given size without replacement, then over events and inputs, before taking the square root. The 95% intervals resample the 12 inputs together with their event sets 20,000 times. The final two columns describe variation around the method's own full sample frequencies. The subset error vanishes at the full sample size, while the independent-draw estimate uses the empirical Bernoulli variance divided by the draw count. Neither measures agreement with the reference.

[Sampling budgets](docs/downloads/local-budget.csv) concern only FLARE and MuMax3 on an H200. The event is a relaxed charge between −1.35 and −0.15, inclusive. The advantage is MuMax3 RMSE minus FLARE RMSE. None of these additional files enters the homepage rankings.

## Dataset A film tests

The [five tabs](docs/downloads/film-all.csv) use the eight homepage checkpoints on a 256 × 256 open film. Each tab orders methods by increasing error, using the full values before display rounding. Each test condition has equal weight within its group.

Select the first 12 distinct initial states in the frozen test manifest, in order. No initial-state group overlaps with training or validation. Each input specifies a spatial current map, pulse duration, temperature and perpendicular field. The five MuMax3 trajectories for each input share these controls and initial state. FLARE, NeuralMAG and MagneX each sample five outcomes per condition. AD, CNO, DPOT, FNO and U-Net each yield a point prediction. The symmetry test uses a separate rotated partner for the first prediction. NeuralMAG and MagneX average the two orientations at every RK4 stage in all five tabs. Each simulation has its own spin field and thermal noise. The symmetry check tests whether the integrator preserves the imposed constraint. The other tabs compare against MuMax3.

Normalize each spin before measurement. Use the field 3.5 ns after pulse shutoff for the reference comparisons. Measure symmetry at shutoff. The hybrid solvers round each phase to the nearest 0.1 ps and use the axis and spectrum corrections described above.

| Tab | Measurement |
|---|---|
| Physics | Spatially average the magnetization vector, then average over draws. Take the Euclidean distance between the predicted and reference vectors. |
| Spin texture | Average spin dot products at separations of 1, 2, 4, 8, 16, 32 and 64 cells along each axis, using pairs inside the film. Average over draws, then compute RMSE between the two sets of 14 correlations. |
| Symmetry | Apply a half-turn about z to the positions and spin vectors. Rotate and negate the current map and negate its amplitude to account for the fixed polarizer. Couple the noise by the same rotation. Rotate the partner prediction back and take the spatial RMS vector difference. |
| Thermal | Compute the empirical Wasserstein distance W₁ between distributions of the spatial mean of m_z. For equal sample counts, average absolute differences of sorted observations. For a single output, average its absolute differences from the five references. Report the population standard deviation within each set of draws separately. |
| Generalization | Average the cellwise angle in degrees over all prediction–reference pairs within a condition. Average the conditions at each temperature, then take the largest group mean. The 30, 150 and 300 K groups have 2, 6 and 4 conditions. The drive, field and initial state can vary with temperature. This measures robustness across held-out conditions within Dataset A. |

For the first four tabs average the per-condition errors over all 12 inputs. Within-condition standard deviations use the same averaging. The [local kit](#local-evaluation-kit) has its own inputs, weights and scoring rules.

## Local evaluation kit

The `MagBench-P2-v1` evaluator runs the separate [128 × 32 current pulse](#current-pulse) with `--dimension pulse`. Use `--dimension all` for six dimensions or select `physics`, `texture`, `symmetry`, `thermal`, `generalization` or `cost` individually. The CLI defaults to `physics` (`MB9-v1`, nine checks over 235 conditions). Only physics accepts `--system`.

The kit is an **open self-test**. Anyone can inspect its inputs and reference quantities, so scores cannot establish performance on a blind holdout. Keep the same checkpoint and inference settings throughout each system. Predict each endpoint from the supplied physical inputs without consulting reference data. Disclose training or tuning overlap. [Load reports locally](https://renjietong1215-gif.github.io/magbench-site/#start) to compare them in the browser. Local reports do not enter published rankings.

## Adapter

```python
def predict(m0, *, system, params, time_ps, seed, samples):
    # Return magnetization directions after time_ps from the supplied state.
    ...
```

```sh
python -m magbench examples/thermal_llg.py --system spin --out spin.json
python -m magbench my_model.py --dimension all --out result.json
python -m magbench my_model.py --dimension pulse --out pulse.json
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
| `J_A_m2`, `fixed_py`, `polarization` | Pulse only. Current density (A/m²), signed y component of the fixed layer, and polarization fraction |
| `mask_x_m`, `mask_y_m`, `mask_halfwidth_m` | Pulse only. Centre coordinates and half-width of the square contact (m) |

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

## Current pulse

**Workload.** Predict 1,024 terminal fields for the same 10 ns experiment. Restart from the same initial film for every prediction. The 1,024 rows are repeats of one physical input. A deterministic model may produce identical fields, but it must compute every row. Never return cached predictions, broadcast one prediction to the other rows, or use a reference trajectory for the restart.

### Film and drive

Use the initial field for base request 48 in [generalization](#generalization), with its original float32 components. [`pulse.inputs()`](magbench/pulse.py) returns this field and the controls for both segments. The external magnetic field is zero throughout.

| Quantity | Setting |
|---|---|
| Film and grid | 500 × 125 × 2 nm, 128 × 32 × 1 cells in x, y, z order, open boundaries |
| Material | Saturation magnetization 700 kA/m, exchange stiffness 10 pJ/m, Gilbert damping 0.02, zero anisotropy and DMI |
| Temperature and field | 0 K, `B_T = (0, 0, 0)` |
| Contact | Centre (64, 0) nm relative to the film centre, half-width 64 nm |
| Polarizer | `fixed_py = -1`, `polarization = 0.62` |
| First segment | 500 ps at `J_A_m2 = 1.5e12` inside the contact, zero outside |
| Second segment | 9,500 ps at `J_A_m2 = 0`. All other parameters stay fixed. |

For column $i$ and row $j$, the cell centre is $x=(i+0.5-64)\Delta x$, $y=(j+0.5-16)\Delta y$. The contact selects cells with both $|x-64\,\mathrm{nm}|<64\,\mathrm{nm}$ and $|y|<64\,\mathrm{nm}$. This strict test covers columns 64 through 96 and all 32 rows, or 1,056 cells. The signed input map is `-fixed_py * J_A_m2 / 1.5e12` inside the contact and zero elsewhere.

Each segment receives the duration of that segment. Normalize each spin in the first prediction and pass it to the second segment. For global row $r=0,\ldots,1023$ and segment $l=0,1$, use `1024 * (810251 + l) + r` for each independent latent draw. Batch size and stream scheduling leave the row-to-seed mapping unchanged. Repeated timing passes regenerate the same streams. At 0 K, thermal noise is zero.

### Published H200 measurement

1. Use one NVIDIA H200 and frozen film weights. Run inference in FP32 with TF32 disabled. Prepare host input buffers, load weights, warm up and select the execution configuration before timing. Candidate configurations include eager execution, fixed-shape execution and CUDA Graph replay, with batch size and stream count selected per model. A batch or stream always uses its own inputs and outputs.
2. On separate tuning windows, compare median elapsed time per field over three trials. NeuralMAG and MagneX use short windows of 50 ps per segment for tuning. Select the fastest configuration that passes validation. Every selected configuration must pass the full 10 ns comparison against the same model in eager mode. The maximum absolute component difference must be at most 10⁻⁴ and the RMS vector difference at most 10⁻⁵. This tests implementation agreement. Physical accuracy is evaluated separately.
3. Synchronize the GPU, then time a complete pass of 1,024 predictions. Include input transfers, any latent generation, both prediction segments, the FP32 normalized restart, final direction normalization in FP64, and transfer of the complete float32 tensor `(1024, 3, 32, 128)` back to host memory. Synchronize again before stopping the timer. Exclude setup, tuning, graph capture, warm-up, post-run checks and file writes.
4. Check finite, unit-length outputs and compare the first batch of every measured pass with the eager 10 ns calculation at the same batch size and seeds. Record three full pass times. The [speed ranking](#speed) uses their median.

In this 128 × 32 experiment, FNO, U-Net and CNO predict each segment in a single network call. FLARE uses ten predictor–corrector steps per segment and draws a new latent field for each row and segment. AD takes one latent integration step during the pulse and 19 afterward. DPOT takes 2 and 38 steps, resetting its history at the segment boundary. NeuralMAG and MagneX integrate at 0.125 ps and refresh their learned field every 1 ps.

### Operator tuning and verification

The published times describe the tested implementations. Optimization effort varies across models. After the shared sweep, we ran a separate FLARE comparison on the same physical H200. We kept all 40 velocity-network evaluations and the original FP32 precision. The optimized implementation reuses conditioning projections within each segment, fuses pointwise modulation, SiLU and open-boundary padding, and combines nearest-neighbor upsampling with boundary padding. We rejected any configuration that changed even one delivered bit.

The selected [implementation](examples/flare.py) processes batches of 128 on four streams with CUDA Graphs. Every pass reproduced all 1,024 fields exactly. Alternating the two implementations on the same card gave medians of 3.377261 s for the prior two-stream configuration and 2.744095 s for the fused four-stream configuration. The latter is the leaderboard time. A subsequent full-size sweep of four versus eight streams gave 2.740892 and 2.744901 s, respectively. An independent three-pass recheck of the four-stream configuration gave 2.747548 s. Fine timing differences can vary across runs. These measurements give no guarantee of a global optimum.

### Physical check

The [reference file](magbench/data/pulse.npz) contains the input, current mask, field at switch-off and terminal fields. We integrated the magnetization in FP64 using projected fourth-order Runge–Kutta with the full nonlocal demagnetizing field, free exchange boundaries and spin-transfer torque. The 0.5 ns pulse ends exactly at a step boundary. The rectangular film uses γ_LL = 2.21 × 10⁵ / μ₀. Each stage updates the effective field. Comparing 0.125 and 0.0625 ps steps gives a vector RMS difference of 8.61 × 10⁻¹¹ at switch-off and below 10⁻¹² after relaxation. This tests time integration on one spatial discretization.

The finer reference has spatial mean mₓ = +0.972563 at 10 ns. The [checker](tools/check_pulse.py) uses every delivered field of the final timed pass. It reports the square root of the mean squared vector distance to that reference across requests and cells, and counts requests in which spatially averaged mₓ has the reference sign. A correct sign alone can hide spatial errors. Repeating an identical input 1,024 times measures throughput under one condition. It provides no evidence for accuracy across different inputs. These checks leave all rankings unchanged.

### Local measurements

The [runner examples](README.md#time-the-10-ns-pulse) cover two interfaces. Both produce a `MagBench-P2-v1` JSON report with `dimensions.pulse`. Local timings depend on the adapter, hardware and execution mode.

| Runner | Warm-up and timing | Interface |
|---|---|---|
| `python -m magbench my_model.py --dimension pulse` | One warm-up pair, then one timed pass of 1,024 sequential pairs | Standard NumPy `predict`, `system="film"`, `samples=1`. The checked interface normalizes in float64 and converts to float32 at both segment boundaries. |
| `python tools/pulse_cuda.py my_batch.py --batch 128` | Eager warm-up and optional graph capture, then three synchronized passes | `predict_batch(m0, *, params, time_ps, seeds)` on one CUDA device. The restart is float32. Each batch must return a float32 tensor of shape `(B, 3, 32, 128)` on that device. |

The CUDA runner passes a Python dictionary of shared SI controls and a CUDA int64 vector of per-row seeds. Choose a positive batch size that divides 1,024. The stream count can range from one to the number of batches. With `--graph`, keep control flow and shapes fixed and consume the seeds on the device. Each stream needs separate mutable buffers. The runner compares each stream's first timed batch against eager execution. It records device details, settings, three individual timings, peak reserved memory and numerical checks in `pulse_info`.

| Field in `dimensions.pulse` | Meaning |
|---|---|
| `seconds` | Elapsed time for the complete 1,024-field pass, or the median of three passes for the CUDA runner |
| `fields_per_s` | 1,024 divided by `seconds` |
| `mean_mx` | Mean x component over all delivered spins and rows of the last pass |
| `error` | Vector RMS difference from the fine terminal reference |
| `agree` | Count of fields with the same sign of mean mₓ as the reference |

## Compute cost

The `cost` dimension records 0.5 ns and 5 ns timing diagnostics. These timings carry no weight in any ranking.

The local evaluator times single-field film calls using the generalization base inputs and seeds. After three warm-ups at each horizon, report median elapsed milliseconds for 96 inputs at 500 ps (`500ps_L1_ms`) and a fixed subset of 20 at 5,000 ps (`5000ps_L1_ms`). This includes the adapter, transfers, output checks, normalization and conversion to float32. `E_B1` is the pooled field error of the timed 500 ps predictions. At 5,000 ps only cost is measured.

The historical measurements used one NVIDIA H200 in eager mode. At both horizons they recorded single-field latency, median throughput in fields/s over ten passes of 96 fields in batches of 48, and peak PyTorch reserved GPU memory in MiB including cache at batch sizes 1 and 48. Local `cost` reports omit batch throughput and GPU memory.

## Leaderboard scoring

The following scoring rules apply to the archived local kit.

The P2 v2 tables report measurements for [eight methods](README.md#methods) on thin films, single spins and domain walls. Each model uses a fixed checkpoint per system. The film tests use a 128 × 32 grid. The [homepage summary](#homepage-summary) uses a separate 256 × 256 workload. A shared method name does not establish that two runs used the same checkpoint or inference code. Local reports and CPU controls leave published rankings unchanged.

### Speed

The [archived 128 × 32 pulse table](docs/downloads/speed.csv) sorts models by **median total seconds per 1,024 complete 10 ns fields**, ascending. Each model runs the [current pulse](#current-pulse) three times on one H200. Throughput equals 1,024 divided by the median seconds. It carries no separate weight. Memory use, physical scores and historical cost measurements have no effect on speed rank.

### Physical performance

The [scoring code](docs/scoring.js) converts each physical measurement into relative points.

1. Round raw values using JavaScript `toFixed` before comparing. Use integer counts, two decimal places for G1–G9, R and percentage points, and five for the remaining scored values.
2. Assign places from 1 to 8. Tied values share the average of the places they occupy. A place $p$ earns $100(8-p)/7$ points. For example, two models tied for first each receive place 1.5 and approximately 92.86 points.
3. The table ranks the selected metric. Equal displayed values share a rank and the next rank skips occupied places, as in 1, 1, 3. The relative points in a metric's detail view describe that metric alone.

Read each column in the direction of its arrow. Inspect raw errors and pass counts to judge whether a model meets a physical tolerance. The combined CSV contains the same six sets of measurements as the individual downloads.

## Reference data

MagBench generated the physics targets for films and walls by integrating magnetization dynamics with fourth-order Runge–Kutta steps of 0.125 ps and 0.08 ps, respectively. [The spin module](magbench/spin.py) computes the G4–G6 targets directly, using Legendre orders 0–48 for the Brown moments. Tolerances are benchmark conventions.

The [data package](magbench/data/) includes physical inputs, kernels and numerical readouts. It also provides MagBench-generated tilt differences and energy gaps, independent RK4 thermal endpoint directions stored as angles, and RK4 terminal fields for the generalization panel. Model checkpoints are downloaded separately.

Physical background includes [micromagnetic equations](https://doi.org/10.1140/epjb/e2019-90599-6), [thermal rotation](https://doi.org/10.1103/PhysRev.130.1677), [DMI boundary conditions](https://doi.org/10.1103/PhysRevB.88.184422) and [field-driven wall motion](https://doi.org/10.1209/0295-5075/100/57002).
