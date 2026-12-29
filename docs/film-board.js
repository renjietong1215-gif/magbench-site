'use strict';

function filmMetric(d) {
  const entries = {
    physics: [
      t('Net magnetization error','平均磁化矢量误差'),
      t('Average the unit spins over the film and then over draws. Measure the Euclidean distance between the predicted and reference mean vectors. This tests both direction and magnitude.','先对薄膜各处的单位自旋取平均，再对各次采样取平均。计算预测与参考平均磁化矢量之间的欧氏距离，同时检验方向和大小。')],
    texture: [
      t('Spin correlation RMSE','自旋关联均方根误差'),
      t('For each axis, average the dot product of spin pairs separated by 1, 2, 4, 8, 16, 32 and 64 cells. Exclude pairs across the film boundary. Compare the two mean correlation curves with an RMS error over all 14 values.','沿两个方向分别计算间隔 1、2、4、8、16、32、64 格的自旋点积均值，只取膜内配对。对采样平均后的 14 个关联值计算预测与参考之间的均方根误差。')],
    symmetry: [
      t('Half-turn RMS error','半转对称误差'),
      t('Rotate the film and spins by 180° around the z axis. Rotate the current map and reverse its sign to account for the fixed polarizer. Rotate the predicted field back at pulse shutoff and measure the spatial RMS vector difference. Random inputs are rotated in pairs. For NeuralMAG and MagneX, field averaging enforces this symmetry. A zero here measures consistency under rotation and can coexist with a large angular error against MuMax3.','薄膜和自旋绕 z 轴旋转 180°，电流图随之旋转并反号，以保持固定的极化方向。撤流时把预测场旋转回来，求两个预测场之差的空间均方根。随机输入也配对旋转。NeuralMAG 和 MagneX 在求场时已施加这一对称性。这一项为零时，与 MuMax3 的夹角仍可能很大。')],
    thermal: [
      t('Distribution error in mean m<sub>z</sub>','平均磁化 z 分量的分布误差'),
      t('Compare distributions of the film-averaged out-of-plane magnetization. The Wasserstein distance W₁ averages absolute differences of sorted samples. For one deterministic output it equals the mean absolute difference from the five reference values.','比较全膜平均磁化 z 分量的分布。将两组样本分别排序，求对应值之差的绝对值均值，得到 Wasserstein 距离 W₁。确定性预测取该单值与五个参考值之差的绝对值均值。')],
    generalization: [
      t('Largest mean angle by temperature','各温度组平均夹角的最大值'),
      t('Average the cellwise angle over all prediction–reference pairs per condition, then average conditions at each temperature. Rank by the largest of the three means. The 30, 150 and 300 K groups contain 2, 6 and 4 conditions. Other controls also vary across these held-out cases.','对每组内所有预测与参考配对计算逐点平均夹角，再按温度等权平均各条件。取三组均值中最大的一项排名。30、150、300 K 各有 2、6、4 个条件，这些测试条件中的其他控制量也有变化。')]
  };
  const [title,detail]=entries[d];
  return {title,detail};
}

function filmScope() {
  return t('NeuralMAG and MagneX use half-turn field averaging. The eight methods use their homepage weights on the first 12 distinct initial states in the test split. Each condition contributes equally to the first four metrics. Each has five MuMax3 references. FLARE, NeuralMAG and MagneX each produce five thermal draws. The other methods produce one field per input. We compare final fields 3.5 ns after shutoff and check symmetry at shutoff.',
    'NeuralMAG 和 MagneX 对原方向和旋转 180° 后的退磁场做旋转平均。8 个方法都用首页权重，取测试集前 12 个不同初态，每组有 5 条 MuMax3 参考轨迹。前四项指标对 12 组条件取等权平均。FLARE、NeuralMAG 和 MagneX 每组各采样 5 次，其余方法每组预测一个场。对称性在撤流时测量，其他分项在撤流 3.5 ns 后比较。');
}
function filmOverview() {
  return '<p>'+filmScope()+'</p>'+physical.map(d=>`<h3><a href="#rank-${d}" data-close>${dimTitle(d)} ↗</a></h3><p>${filmMetric(d).detail}</p>`).join('');
}
function filmRanks(d) {
  return summaryRows.map(r=>({name:r.name,...window.filmScores[r.name]}))
    .sort((a,b)=>a[d]-b[d])
    .map((r,i,rows)=>({...r,rank:1+rows.findIndex(q=>q[d]===r[d])}));
}
function filmNumber(d,v) {
  return d==='generalization'?v.toFixed(3)+'°':(v>0 && v<1e-5?v.toExponential(2):v.toFixed(6));
}
function filmLinks(name) {
  return `<div class="stat-list">${physical.map(d=>`<button data-film="${d}" data-method="${name}">
    <span>${dimTitle(d)}</span><b>${filmNumber(d,window.filmScores[name][d])}</b><em>›</em></button>`).join('')}</div>`;
}
function filmDetail(d,name) {
  const r=filmRanks(d).find(q=>q.name===name);
  const metric=filmMetric(d);
  const more=d==='generalization'?r.by_temperature.map((v,i)=>`<p>${[30,150,300][i]} K · <b>${filmNumber(d,v)}</b></p>`).join(''):
    d==='thermal'?`<p>${t('Mean within-condition standard deviation','组内标准差均值')} · ${name} ${r.pred_sd_mz.toFixed(6)} · MuMax3 ${r.ref_sd_mz.toFixed(6)}</p>`:'';
  pop(metric.title,`<div class="interpret"><b>#${r.rank} · ${name} · ${filmNumber(d,r[d])}</b></div>
    <p>${metric.detail}</p>${more}<p>${filmScope()}</p>
    <div class="actions"><a class="btn small" href="#rank-${d}" data-close>${t('Compare methods','比较模型')}</a>
    <button class="btn small" data-summary-row="${name}">${name} ↗</button></div>`,dimTitle(d)+' · 256 × 256');
}
function filmTable() {
  const d=view, metric=filmMetric(d);
  $('board-top').innerHTML=boardHeader()+`
    <div class="rank-caption summary-caption"><div><b>256 × 256 · ${t('12 test conditions','12 组测试条件')}</b>
    <button class="text-link" data-film-help>${icon('info',15)} ${t('Measurement details','测量方法')}</button></div>
    <span>${t('Lower is better','越低越好')}</span></div>`;
  revealTab();
  const rows=filmRanks(d), denom=rows.at(-1)[d]||1;
  $('score-table').innerHTML=`<div class="scroll"><table class="summary-table film-table" aria-label="${dimTitle(d)}">
    <thead><tr><th scope="col"><span class="position">#</span>${t('Method','方法')}</th>
    <th scope="col" aria-sort="ascending"><button data-film-help>${metric.title} ↓</button></th></tr></thead>
    <tbody>${rows.map(r=>`<tr><td><button class="model-link" data-summary-row="${r.name}"><span class="position ${r.rank===1?'best':''}">${r.rank}</span>${r.name}</button></td>
    <td><button class="film-value" data-film="${d}" data-method="${r.name}"><span class="film-track" aria-hidden="true"><i style="width:${100*r[d]/denom}%"></i></span><b>${filmNumber(d,r[d])}</b></button></td></tr>`).join('')}</tbody>
  </table></div>`;
  $('notes').innerHTML=`<div class="explain">${icon('info',18)}<p>${metric.detail} <a href="#protocol">${label('protocol')}</a></p></div>`;
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b)return;
  const {film,method,filmHelp}=b.dataset;
  if(film)filmDetail(film,method);
  if(filmHelp!==undefined)pop(filmMetric(view).title,`<p>${filmMetric(view).detail}</p><p>${filmScope()}</p>`,dimTitle(view));
});
