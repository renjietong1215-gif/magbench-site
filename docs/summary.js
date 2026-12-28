'use strict';
// The 256 × 256 experiment is independent of the 1,024-field timing reports.
// Only the literature key is shared with the other experiments.
const methodName = key => ({
  'Schaffer–Exl AD':'AD', 'DPOT-Ti':'DPOT', 'CNO-FM':'CNO'
})[key] || key;

const summaryRows = [
  {key:'FNO', grid:256, fp:64, batch:32, complete:7184, tail:8, share:0.6204856693333266, degrees:45.10048552849492, draws:1},
  {key:'U-Net', grid:256, fp:64, batch:64, complete:2216, tail:8, share:0.6679392803951709, degrees:37.36932300614247, draws:1},
  {key:'FLARE', grid:256, fp:16, batch:64, complete:1442, tail:1, share:0.05528454748990225, degrees:32.79073209934553, draws:5},
  {key:'DPOT-Ti', grid:256, fp:64, batch:32, complete:758, tail:1, share:0.6042539162112961, degrees:34.262169601869495, draws:1},
  {key:'Schaffer–Exl AD', grid:256, fp:64, batch:128, complete:576, tail:1, share:0.8371207916272412, degrees:35.957291097451076, draws:1},
  {key:'CNO-FM', grid:256, fp:64, batch:16, complete:108, tail:1, share:0.9176938028255427, degrees:51.45332906885586, draws:1},
  {key:'NeuralMAG', grid:256, conditions:1, draws:1, degrees:30.69364235607831, fp:32, batch:32, complete:0, tail:32, share:0.0172, interval:[0.54784,0.55296]},
  {key:'MagneX', grid:256, conditions:1, draws:1, degrees:71.13740353016875, fp:32, batch:32, complete:0, tail:32, share:0.0164, interval:[0.52224,0.52736]}
].map(r=>({conditions:100, ...r, name:methodName(r.key), throughput:r.complete+r.tail*r.share,
  angle:r.degrees==null ? null : r.degrees/180*100}));

function summaryRanks(metric) {
  const qualifies=r=>r[metric]!=null && (metric!=='angle' || r.conditions===100);
  const eligible=summaryRows.filter(r=>r.grid===256 && qualifies(r));
  const compare=(a,b)=>metric==='angle' ? a.angle-b.angle : b.throughput-a.throughput;
  const rankedRows=eligible.sort(compare).map((r,_,rows)=>({
    ...r, rank:1+rows.findIndex(v=>v[metric]===r[metric])
  }));
  return rankedRows.concat(summaryRows.filter(r=>r.grid===256 && !qualifies(r)));
}

function summaryTitle(key) {
  return key==='angle' ? t('Test-set angular error','测试集角误差') : t('60 s throughput','60 秒吞吐量');
}
function summaryRules() {
  return `<h3>${summaryTitle('throughput')} ↑</h3>
    <p>${t('Each run uses one H200. Each trajectory repeats the 256 × 256 initial state and current pulse of the first test case. Evolution continues after the pulse ends. Each prediction returns the entire magnetization field at 10 ns to the host. The 60 s window includes transfers and synchronization after warm-up.',
    '在单张 H200 上重复使用首个测试条件的 256 × 256 初态和电流脉冲，撤流后继续演化。每条轨迹只把 10 ns 时的完整磁化场传回主机。预热后计时 60 秒，含传输与同步。')}</p>
    <p>${t('Equivalent trajectories count completed fields plus the fraction of the final batch inside the window. For the two solvers that finish no fields in 60 s, we estimate progress from the midpoint of a 16-step polling interval.',
    '等效轨迹数为完整交付数加上尾批按时间比例折算的条数。两种求解器在 60 秒内没有交付完整终态，每 16 步记录一次进度，取截止时所在区间的中点折算。')}</p>
    <p>${t('FNO and U-Net advance in 1 ns windows, splitting the first at pulse shutoff. Their 10 ns runs use 11 network calls. Each call starts from the previous prediction. FLARE uses independent noise for each trajectory and segment. Repeating a deterministic prediction measures throughput only.',
    'FNO 和 U-Net 每 1 ns 接续一次，在首个区间内按实际撤流时刻再切分。10 ns 共调用 11 次网络，每次接上一段的预测场。FLARE 每条轨迹的两段均独立抽取噪声。确定性模型重复计算同一输入只用于测速。')}</p>
    <h3>${summaryTitle('angle')} ↓</h3>
    <p>${t('Dataset A has 100 test conditions with five thermal reference fields each. Read out the field after a 0.2–1 ns pulse and 3.5 ns of relaxation. These endpoints span 3.7–4.5 ns. The 10 ns run measures throughput only.',
    'Dataset A 测试集有 100 组条件，每组 5 个热涨落参考终态。通电 0.2–1 ns，撤流 3.5 ns 后读出磁化场，终态时刻为 3.7–4.5 ns。10 ns 任务只用于测速。')}</p>
    <p>${t('Normalize both magnetization vectors at each cell. Take the arccosine of their dot product clipped to [−1, 1]. Average over cells and every prediction–reference pair within each condition, then give all conditions equal weight. Divide the mean angle by 180° and express it as a percentage. Only results covering all 100 conditions enter the angular error ranking. NeuralMAG and MagneX each have one thermal prediction for the first condition, compared with the same five reference fields.',
    '将每个网格点的两个磁化矢量归一化，点积截到 [−1, 1] 后取反余弦。每组内对所有网格点、所有预测与参考的配对求均值，再对 100 组等权平均。平均夹角除以 180°，用百分数表示。角误差排名仅计入测完 100 组的方法。NeuralMAG 和 MagneX 各测了首组条件的一条热轨迹，与相同的 5 个参考终态比较。')}</p>`;
}

const formatCount = value => value.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
function showSummaryRow(r) {
  const note = {
    'AD':t('AD maps the current onto a 14 × 14 latent grid by area. The quadratic energy term includes the outer ring. One latent state evolves continuously through pulse shutoff. The adaptive Tsit5 solver uses relative and absolute tolerances of 10⁻⁷ and 10⁻⁹.',
      'AD 按面积加权将电流图映射到 14 × 14 的潜空间网格，二次能量项覆盖最外圈。撤流后从通电末的状态继续演化。Tsit5 自适应积分的相对容差为 10⁻⁷，绝对容差为 10⁻⁹。'),
    'FLARE':t('FLARE samples two rotation fields by flow matching. During the pulse and again after shutoff, seven second-order Ralston steps call the velocity network 14 times. The two segments use independent noise. The validation split determined the sampler with weights held fixed. FP16 autocast, fused normalization and CUDA Graphs accelerate the network. Integration and field delivery use FP32.',
      'FLARE 通过流匹配分别采样通电和撤流两段的旋转场。每段用二阶 Ralston 法积分 7 步，调用速度场网络 14 次，两段使用独立噪声。采样设置在验证集上选定，模型权重冻结。网络采用 FP16 混合精度、融合归一化算子和 CUDA Graph 加速。积分和磁化场回传使用 FP32。'),
    'FNO':t('FNO predicts the field at each window boundary. It enforces conjugate symmetry before the real inverse Fourier transform.',
      'FNO 预测每个时间区间末的磁化场。实数逆傅里叶变换前，先校正频谱的共轭对称性。'),
    'U-Net':t('U-Net directly predicts one field per interval from the preceding field, physical controls and interval duration.',
      'U-Net 每次根据上一段的磁化场、物理条件和本段时长，直接预测本段终态。'),
    'DPOT':t('DPOT is fine-tuned on 256 × 256 fields with 8 × 8 patches. Only its positional embedding is interpolated to 32 × 32. The ten-frame history continues across pulse shutoff. Each segment ends with a shorter step when needed.',
      'DPOT 在 256 × 256 全场上微调，按 8 × 8 分块，仅对位置编码插值。撤流时保留十帧历史，每段不足 250 ps 的余量按实际时长推进。'),
    'CNO':t('CNO processes the 256 × 256 field directly. Each level doubles its spatial dimensions relative to training at 128 × 128. The filters, sampling ratios and learned weights stay fixed.',
      'CNO 直接处理 256 × 256 全场。相对于 128 × 128 训练网格，各层空间尺寸加倍，滤波器、采样倍率和权重保持不变。'),
    'NeuralMAG':t('A real-space network estimates the demagnetizing field during RK4 integration.',
      '在 RK4 积分过程中，实空间网络估计退磁场。'),
    'MagneX':t('A learned demagnetization operator supplies the field during RK4 integration.',
      '在 RK4 积分过程中，用训练好的退磁算子计算退磁场。')
  }[r.name];
  const direct = {FNO:['38,812.22','24.08%'],'U-Net':['12,150.75','18.52%']}[r.name];
  const roll = direct ? `<p>${t('The 10 ns run uses ten consecutive 1 ns windows. The first splits at current shutoff, giving 11 network calls. Each prediction feeds the next call. Only the last field returns to the host. Accuracy follows the same schedule with a shorter last interval if needed.',
    '10 ns 分成连续 10 个 1 ns 区间。首个区间在撤流时分成两段，共调用网络 11 次。每次接入自己的预测，只回传最后一帧。测试集沿用相同分段规则，末段按剩余时长计算。')}</p>
    <p>${t(`The training target was 3.5 ns after shutoff. With the same weights and just two calls, one per physical phase, throughput was ${direct[0]} per 60 s and test error was ${direct[1]}. The 10 ns timing in that comparison extrapolated beyond the trained relaxation time.`,
    `训练目标是撤流 3.5 ns 后的场。使用相同权重、通电和撤流各预测一次时，60 秒吞吐量为 ${direct[0]}，测试集角误差为 ${direct[1]}。该对照在 10 ns 测速时需要外推到更长的撤流时间。`)}</p>` : '';
  const progress = r.interval ? t(
    `No full field returned by 60 s. The 16-step polling interval bounds the equivalent count between ${r.interval.join(' and ')}.`,
    `60 秒内完整交付 0 条。按每 16 步的进度记录，等效轨迹数介于 ${r.interval.join(' 与 ')} 之间。`)
    : t('The final batch counts in proportion to its time inside the 60 s window.',
        '最后一批按落在 60 秒窗口内的耗时比例折算。');
  const accuracy = `<p><b>${r.degrees.toFixed(4)}° / 180° ≈ ${r.angle.toFixed(2)}%</b></p><p>${r.conditions===1 ? t(
      'One of 100 test conditions, excluded from the angular error ranking. NeuralMAG and MagneX each produced one thermal trajectory for the first test pulse (0.632 ns). We compared the relaxed field with the same five references 3.5 ns after shutoff.',
      '仅测首组条件（1/100），不参与角误差排名。NeuralMAG 和 MagneX 各运行一条热轨迹，脉冲持续 0.632 ns。撤流 3.5 ns 后，分别与同组 5 个参考终态逐格比较。') : t(
      `Each of the 100 conditions contributes ${r.draws} × 5 prediction–reference pairs. The fields are read out 3.5 ns after the pulse ends.`,
      `100 组条件等权。每组 ${r.draws} 次预测与 5 个参考终态逐一配对，均在撤流 3.5 ns 后读出。`)}</p>`;
  pop(r.name,`<p>${note} ${methodPaper(r.key)}</p>${roll}
    <h3>${summaryTitle('throughput')}</h3>
    <div class="formula">${r.complete.toLocaleString('en-US')} + ${r.tail} × ${(r.share*100).toFixed(4)}% ≈ ${formatCount(r.throughput)}</div>
    <p>${progress} ${t('Batch size','主批量')} ${r.batch} · ${r.fp===16?'FP16 / FP32':'FP'+r.fp}</p>
    <h3>${summaryTitle('angle')}</h3>${accuracy}
    ${r.name==='AD' ? `<h3>${t('Separate check · 12 local pulses','独立复测 · 12 组局域脉冲')}</h3>
    <p>${t('The same AD weights were evaluated on one initial field with local pulses at four sites. Each condition pairs one prediction with 300 MuMax3 reference fields. This check is separate from the 100-condition ranking.',
      '使用同一份 AD 权重，在同一初态的四个位置施加局域脉冲。每组用 1 个预测场与 300 个 MuMax3 参考场逐一比较。这 12 组结果单独报告，不计入首页 100 组测试排名。')}</p>
    <p>${t('Mean angular error at pulse shutoff','通电末平均夹角')} <b>29.49°</b><br>
    ${t('Mean angular error after 3.5 ns of relaxation','撤流 3.5 ns 后平均夹角')} <b>32.54°</b></p>
    <p><a download href="downloads/ad-local.csv">${t('Download the local pulse results (CSV)','下载局域脉冲汇总（CSV）')}</a></p>` : ''}
    <button class="text-link" data-summary-rules>${icon('info',16)} ${t('Measurement details','查看测量方法')}</button>`,
    `1 × H200 · ${r.grid} × ${r.grid}`);
}

function summaryTable() {
  const head = key => {
    const active=sortKey===key, angle=key==='angle';
    return `<th scope="col" aria-sort="${active?(angle?'ascending':'descending'):'none'}">
      <button data-summary-sort="${key}">${summaryTitle(key)} ${angle?'↓':'↑'}
      <small>${angle?t('Ranked on 100 cases<span>3.7–4.5 ns</span>','100 组参与排名<span>3.7–4.5 ns</span>'):t('10 ns · equivalent trajectories','10 ns · 等效轨迹数')}</small></button></th>`;
  };
  const row = r => {
    const attr=`data-summary-row="${r.name}"`;
    const angle=r.angle.toFixed(2)+'%';
    const scope=r.conditions===1 ? t('1 case','单组')+' · ' : '';
    return `<tr><td><button ${attr} class="model-link"><span class="position ${r.rank===1?'best':''}">${r.rank||'–'}</span>${r.name}</button></td>
      <td><button ${attr} aria-label="${r.name} · ${summaryTitle('throughput')} · ${formatCount(r.throughput)}">${r.interval?'≈ ':''}${formatCount(r.throughput)}</button></td>
      <td><button ${attr} aria-label="${r.name} · ${summaryTitle('angle')} · ${scope}${r.degrees.toFixed(2)}° · ${angle}"><small>${scope}${r.degrees.toFixed(2)}°</small>${angle}</button></td></tr>`;
  };
  const rows=summaryRanks(sortKey);
  $('score-table').innerHTML=`<div class="scroll"><table class="summary-table by-${sortKey}" aria-label="${label('home')}">
    <thead><tr><th scope="col"><span class="position">#</span>${t('Method','方法')}</th>${head('throughput')}${head('angle')}</tr></thead>
    <tbody>${rows.map(row).join('')}</tbody></table></div>`;
  $('notes').innerHTML='';
}
document.addEventListener('click',e=>{
  const button=e.target.closest('button');
  if(!button)return;
  const d=button.dataset;
  if(d.summarySort){
    sortKey=d.summarySort;
    summaryTable();
    $('score-table').querySelector(`[data-summary-sort="${sortKey}"]`).focus({preventScroll:true});
  }
  if(d.summaryRow)showSummaryRow(summaryRows.find(r=>r.name===d.summaryRow));
  if(d.summaryRules!==undefined)pop(t('How to read the leaderboard','榜单说明'),summaryRules(),'1 × H200 · 256 × 256');
});
