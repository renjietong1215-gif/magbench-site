# MagBench · MB9-v1

Run one system or all three. A complete run measures nine observables over 235 conditions. This is an **open self-test**. Anyone can inspect the inputs and reference quantities, so scores cannot establish performance on a blind holdout. Keep the same model and inference settings throughout each system. Use only the supplied physical inputs and your own model to predict each endpoint.

## Adapter

```python
def predict(m0, *, system, params, time_ps, seed, samples):
    # Return magnetization directions after time_ps from the supplied state.
    ...
```

```sh
python -m magbench examples/thermal_llg.py --system spin --out spin.json
python -m magbench my_model.py --system all --out result.json
```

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
| `film` | 32 × 128 | One sample per call. For condition $j$, base seed $60339918+4096j$ couples times and damping settings. For stochastic models add `--stochastic`. G3 then uses 1,024 paths with seed offsets $3k,3k+1,3k+2$ for direct, first half and second half. |
| `spin` | 1 × 1 | 33 independent requests, seeds 40000–40032. Each returns $K=1024$ endpoints, regardless of the film setting. |
| `wall` | 32 × 128 | One sample per call. Seed $60324419+i$ pairs every field and time for material and polarity combination $i$. |

## Scoring

For each condition, divide each error by its tolerance and take the largest ratio $r$. The score is $100/(1+r)$. A condition passes when $r\leq1$. A missing wall feature scores zero and stays in the denominator. Each check reports the mean score and the number passed separately. Compare like columns and sampling settings. There is no combined rank. A star denotes a reference value.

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

## Reference data

MagBench generated the numerical targets by integrating magnetization dynamics with fourth-order Runge–Kutta steps of 0.125 ps for films and 0.08 ps for walls. The [data package](magbench/data/) contains film inputs, demagnetizing kernels and scalar readouts, plus wall conditions and scalar targets. [The spin module](magbench/spin.py) computes thermal targets directly, using Legendre orders 0–48 for the Brown moments. Tolerances are benchmark conventions.

Physical background includes [micromagnetic equations](https://doi.org/10.1140/epjb/e2019-90599-6), [thermal rotation](https://doi.org/10.1103/PhysRev.130.1677), [DMI boundary conditions](https://doi.org/10.1103/PhysRevB.88.184422) and [field-driven wall motion](https://doi.org/10.1209/0295-5075/100/57002).
