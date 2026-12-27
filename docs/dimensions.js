'use strict';
const rules=window.scoreRules, dims=Object.keys(rules.groups), cfg=window.scoreConfig;
const physical=dims.filter(k=>k!=='cost'), speedKeys=['5000ps_L1_ms','5000ps_Q48_fields_per_s'];
const qualityShare=d=>100*cfg[d]/physical.reduce((s,k)=>s+cfg[k],0);
const shareLabel=d=>d==='cost'?'5 ns':+qualityShare(d).toFixed(3)+'%';
const ranked=window.publicRanks(cfg,'speed'),qualityRanks=window.publicRanks(cfg,'quality');
const runs=window.measuredRuns, names=ranked.map(r=>r.name);
const totals=Object.fromEntries(qualityRanks.map(r=>[r.name,{quality:r.total,...r.scores,speed:ranked.find(a=>a.name===r.name).total}]));
const dimTitle=d=>({
 speed:t('5 ns speed','5 ns 速度榜'),quality:t('Physical performance','物理表现榜'),physics:t('Physics','物理一致性'),
 texture:t('Spin texture','自旋纹理'),symmetry:t('Symmetry','对称性'),thermal:t('Thermal','热涨落'),
 generalization:t('Generalization','跨条件泛化'),cost:t('Compute','计算成本'),controls:t('Controls','对照基线')
})[d];
function dimText(d){
  return ({
   physics:t('Nine equally weighted checks cover thin films, thermal spins and domain walls. Each uses the mean over its own conditions. Pass counts are shown separately.','薄膜、热自旋和畴壁各有三项检验。每项先计算条件均分，九项的相对得分等权汇总。通过数单列展示。'),
   texture:t('At 500 ps, do films with identical mean magnetization respond differently to opposite local tilts? We test 24 materials, 13 fields and both orientations. Only response error enters the score.','初态平均磁化相同，局部倾角相反，500 ps 后薄膜的响应有何差异？测量 24 种材料、13 个场强和两种朝向。仅用响应误差计分。'),
   symmetry:t('Reflect both film and drive, then map the output back. Mirror error and the number of correct energy orders in both orientations each carry half the weight.','将薄膜和驱动一起反射，再把预测结果映回原坐标。镜像误差与两种朝向都排对能量顺序的对数各占一半。'),
   thermal:t('For each of 33 inputs, compare 1,024 sampled endpoints with an independent RK4 ensemble. Energy distance, longitudinal distribution error and the four-budget mean of probability scores each count one third.','33 个输入各采样 1,024 次，与独立 RK4 参考分布比较。能量距离、纵向分布误差、四种采样预算下概率得分的均值各占三分之一。'),
   generalization:t('At 500 ps, pair 96 base inputs with each of seven changes. Changed-field error E and response R each carry half the weight. The base error is for context.','在 500 ps，将 96 个基准输入与七种变化逐一配对。变化后的场误差 E 和响应得分 R 各占一半，分别对七项等权汇总。基准误差只作参照。'),
   cost:t('Only 5 ns delivery latency for a single field and throughput in batches of 48 count toward speed, with equal shares. Both were measured on one NVIDIA H200 in eager mode. Memory and 0.5 ns measurements are shown for context. We did not measure 5 ns field accuracy.','速度榜仅使用 5 ns 的单条交付延迟与批量 48 的吞吐量，两项等权。采用单张 NVIDIA H200 即时执行。显存及 0.5 ns 数据只作参照。5 ns 未测场精度。')
  })[d];
}
function rubric(){
 return t('Speed and physical performance are ranked independently. Rank the eight fitted models on each metric in the direction shown. Use displayed precision and average tied places. Convert place to points with 100 × (8 − place) / 7. The speed score averages the two 5 ns metrics. Physical performance combines five dimension scores using the shares below. All scores are relative to these eight runs.','速度与物理表现分开排名。每个指标按箭头方向排列八个模型，按展示精度判定并列，并列取所占名次的平均值。单项相对分 = 100 × (8 − 平均名次) / 7。速度分只取 5 ns 两项的平均。物理表现分按下列比例汇总五维得分。分数反映这八次实测之间的相对位置。');
}
function metricBook(){
 const book={};
 const add=(d,key,title,explain,unit='',neutral=false)=>{book[key]={d,key,title,explain,unit,neutral}};
 for(let g=1;g<=9;g++){
   const q=task(g);
   add('physics','G'+g,'G'+g+' · '+q.name,q.description);
   add('physics','passG'+g,'G'+g+' · '+q.name,q.description,' / '+q.count);
 }
 add('texture','mean_error',t('Response error','响应误差'),t('Take the RMS vector error between predicted and reference differences of the two final fields. Average over pairs and orientations. Predicting no change gives 0.35887. All eight point estimates exceed this baseline.','先将两倾角的终态作差，求预测差场与参考差场之间的矢量均方根误差，再对各配对和朝向平均。零响应误差为 0.35887，八个模型的误差点估计均高于它。'));
 add('texture','excess',t('Excess error','超额误差'),t('Subtract the zero-response error from the response error. A positive value means that predicting the same field for both tilts would have been closer. The interval shows paired 95% uncertainty.','响应误差减去零响应误差。正值表示给两种倾角相同的预测反而更接近参考。区间为配对估计的 95% 区间。'));
 add('texture','amplitude',t('Amplitude','响应幅度'),t('Mean RMS size of the predicted difference field. The reference amplitude is 0.35887. A small amplitude can hide a weak response.','两种倾角预测终态差场的均方根幅度取平均。参考值为 0.35887，偏小提示预测响应可能过弱。'),'',true);
 add('texture','zero_response',t('Zero response','零响应误差'),t('Error of a prediction insensitive to tilt. This equals the mean RMS amplitude of the reference difference.','忽略倾角变化时的响应误差，等于参考差场的平均均方根幅度。'),'',true);
 add('symmetry','mirror',t('Mirror RMS','镜像误差'),t('Mean RMS mismatch after reversing the spatial reflection and transforming axial spin components. A frozen prediction has zero mismatch but cannot order the energies.','对空间坐标作逆反射并变换轴矢量分量，求两个预测场之间的平均均方根差。保持初态也能得到零镜像误差，却无法判定能量顺序。'));
 add('symmetry','both',t('Both correct','双向正确'),t('Among 304 pairs with stable reference energy ordering, count those correctly ordered in both orientations. Unresolved pairs earn no credit.','在 304 对参考能量顺序稳定的样本中，两种朝向都判断正确的对数。未判定的样本没有得分。'),' / 304');
 add('symmetry','coverage',t('Coverage','覆盖率'),t('Fraction of 304 reference pairs with a nonzero, resolvable energy gap in both orientations.','304 对稳定参考中，模型在两种朝向上均能分辨能量差的比例。'));
 add('symmetry','dual_accuracy',t('Joint accuracy','双向准确率'),t('Pairs correct in both orientations divided by resolved pairs. Undefined at zero coverage.','双向正确对数除以可判定对数。覆盖率为零时无定义。'));
 add('symmetry','mean_accuracy',t('Per orientation','逐朝向准确率'),t('Divide twice the both-correct count plus the one-correct count by twice the resolved count.','双向正确数的两倍加单向正确数，再除以可判定对数的两倍。'));
 for(const [k,en,cn] of [['resolved','Resolved','可判定'],['one','One correct','仅一向正确'],['neither','Neither correct','双向错误'],['unresolved','Unresolved','未判定']])
   add('symmetry',k,t(en,cn),t('The 304 stable pairs split into resolved and unresolved pairs. The resolved set splits into both, one or neither orientation correct.','304 对稳定样本分为可判定和未判定。可判定样本再按两种朝向中判对的次数分为双向正确、仅一向正确和双向错误。'),'',true);
 add('thermal','energy_x1000',t('Energy ×10³','能量距离 ×10³'),t('Distribution distance, 1,000 × (2C − Wₓ − Wᵧ), where Wᵧ measures the reference spread. Self-pairs are excluded. Finite samples can give slightly negative estimates.','分布距离为 1,000 × (2C − Wₓ − Wᵧ)，Wᵧ 表示参考分布内部弦距。去掉样本与自身的配对，有限样本估计可略为负值。'));
 add('thermal','Iz_x1000',t('Iᶻ ×10³','纵向误差 ×10³'),t('Integrate the squared difference between the two cumulative distributions of m_z over [−1, 1]. Correct for finite sample variance and multiply by 1,000.','将两组 m_z 的累积分布之差平方，在 [−1, 1] 上积分。扣除有限样本方差后乘以 1,000。'));
 for(const k of [1,4,8,1024])add('thermal','K'+k+'_pp','K = '+k,t('RMS error in threshold probabilities using K draws without replacement. Thresholds are uniform on [−1, 1] and the target is the empirical reference distribution. Units are percentage points.','从预测分布中无放回抽取 K 次，估计超过阈值的概率。阈值在 [−1, 1] 均匀分布，目标为经验参考分布。取概率误差的均方根，单位为百分点。'),' pp');
 add('thermal','C',t('Cross distance C','交叉弦距 C'),t('Mean chord length between a predicted and a reference spin. A small value alone can reward an overly narrow distribution.','预测与参考自旋之间的平均弦长。分布过窄也可能使这个量偏小。'));
 add('thermal','WX',t('Spread Wₓ','内部弦距 Wₓ'),t('Average chord length between distinct predicted samples. Identical outputs give zero.','不同预测样本之间的平均弦长。所有样本完全相同时为零。'),'',true);
 const err=t('Pool squared vector differences across the 96 inputs and all sites, then take the square root of their mean. Each spin is normalized.','对 96 个输入及全部格点的单位磁化矢量误差平方取平均，再开方。');
 add('generalization','base_E',t('Base E','基准 E'),err);
 const axes=[['drive','Drive','驱动','ΔBₓ = −32 mT'],['Ms','Mₛ','磁化强度','Mₛ = 900 kA/m'],['damping','Damping','阻尼','α = 0.030'],['width','Width','宽度',t('Width 160 nm','宽度 160 nm')],['thickness','Thickness','厚度',t('Thickness 4 nm','厚度 4 nm')],['wall','Wall','畴壁',t('Initial 180° wall','初始 180° 畴壁')],['joint','Joint','联合变化','Mₛ = 900 kA/m + 160 nm']];
 for(const [k,en,cn,value] of axes){
   add('generalization',k+'_E',t(en,cn)+' E',value+' · '+err);
   add('generalization',k+'_R',t(en,cn)+' R',value+' · R = 100(1 − ‖Δm̂ − Δm‖ / ‖Δm‖). '+t('Compare the predicted change with the reference change. Repeating the base prediction scores zero. Negative values mean a larger response error.','比较预测变化与参考变化。复用基准预测得零分，负值意味着响应误差更大。'),'%');
 }
 for(const ps of [500,5000]){
   const prefix=ps+'ps_',tag=ps/1000+' ns · ';
   add('cost',prefix+'L1_ms',tag+t('Latency','延迟'),t('Median single-request time after three warm-ups, including transfers, sampling, normalization and synchronization. Use 96 inputs at 0.5 ns and 20 at 5 ns.','三次预热后，统计单条端到端延迟中位数，含传输、采样、归一化及同步。0.5 ns 测 96 条，5 ns 测 20 条。'),' ms');
   add('cost',prefix+'Q48_fields_per_s',tag+t('Throughput','吞吐量'),t('Median throughput over ten passes. Each pass processes 96 fields in batches of 48 on one H200.','单张 H200 上每轮处理 96 个场，每批 48 个，取十轮吞吐量中位数。'),t(' fields/s',' 场/秒'));
   for(const b of [1,48])add('cost',prefix+'R'+b+'_MiB',tag+t('Memory','显存')+' B'+b,t('Peak GPU memory reserved by PyTorch, including its cache, for the indicated batch size.','该批大小下 PyTorch 峰值预留显存，包括分配器缓存。'),' MiB');
 }
 for(const b of [1,48])add('cost','E_B'+b,t('Timed E','计时误差 E')+' B'+b,t('Field RMS error of the actual timed outputs at 0.5 ns. At 5 ns only computational cost was measured.','使用 0.5 ns 计时调用的实际输出计算场均方根误差。5 ns 只测计算开销。'));
 for(const m of Object.values(book))if(m.d==='cost'&&!speedKeys.includes(m.key))m.neutral=true;
 return book;
}
