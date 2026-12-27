'use strict';
const rules=window.scoreRules, dims=Object.keys(rules.groups), cfg=window.scoreConfig;
const physical=dims.filter(k=>k!=='cost'), speedKeys=['seconds','fields_per_s','batch','streams','error','agree'];
const qualityShare=d=>100*cfg[d]/physical.reduce((s,k)=>s+cfg[k],0);
const shareLabel=d=>d==='cost'?'1,024 × 10 ns':+qualityShare(d).toFixed(3)+'%';
const ranked=window.publicRanks(cfg,'speed'),qualityRanks=window.publicRanks(cfg,'quality');
const runs=Object.fromEntries(ranked.map(r=>[r.name,{...window.measuredRuns[r.name],...r.scores}])), names=ranked.map(r=>r.name);
const totals=Object.fromEntries(qualityRanks.map(r=>[r.name,{quality:r.total,...r.scores,speed:ranked.find(a=>a.name===r.name).total}]));
const dimTitle=d=>({
 summary:t('Speed and error','速度与误差'),speed:t('128 × 32 timing','128 × 32 计时'),quality:t('Physical performance','物理表现榜'),physics:t('Physics','物理一致性'),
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
   cost:t('One H200 delivers 1,024 final fields on the 128 × 32 grid per pass. Each run starts from the same film at 0 K, with current on for 0.5 ns and off for 9.5 ns. Time determines rank. Click a value for the three trials and the physical comparison.','每轮在单张 H200 上交付 1,024 个 128 × 32 终态。每次从同一块 0 K 薄膜的相同初态出发，通电 0.5 ns，撤流后再演化 9.5 ns。按耗时排名，点击数字查看三轮原始记录和物理对照。')
  })[d];
}
function rubric(){
 return t('The 128 × 32 experiment ranks methods by the median total time of three passes, fastest first. Physical performance ranks five dimensions separately. On each physical metric, compare the eight models at the displayed precision. Average tied places and award 100 × (8 − place) / 7 points. Combine the five scores with the weights below.','128 × 32 计时取三轮总耗时的中位数，用时短的排在前面。物理表现榜独立汇总五个维度。每项物理指标按展示精度排列八个模型，并列取所占名次的平均值，单项相对分为 100 × (8 − 平均名次) / 7。五维得分按下列权重汇总。');
}
function pulseProtocol(){
 return '<p>'+dimText('cost')+'</p><p>'+t('The 128 × 32 open film starts at zero external field. A local +1.5 × 10¹² A/m² pulse acts on 1,056 cells. Each request computes both segments and returns only the full field at 10 ns. Identical inputs can give identical deterministic outputs. Stochastic draws have distinct seeds.','128 × 32 格点的开边界薄膜，外场为零。在 1,056 个格点施加 +1.5 × 10¹² A/m² 电流脉冲。每次都计算通电和撤流两段，只交付 10 ns 的完整磁化场。相同输入下，确定性模型可以得到相同输出，随机模型逐次使用独立种子。')+'</p><p>'+
 t('Each model uses a validated batch size and stream count. Timings include host transfers, sampling, inference, normalization and synchronization. Loading, tuning and warm-up happen before timing. TF32 is disabled. The search covers a finite set of configurations.','每个模型独立选择通过校验的批大小与并行流数。计时包括主机与显卡间传输、采样、推理、归一化和同步。加载、调优、预热在计时前完成。关闭 TF32。所测配置只覆盖有限的搜索范围。')+'</p><p>'+
 t('The FP64 projected RK4 reference gives mean mₓ = +0.972563 at 10 ns. Halving the step from 0.125 ps to 0.0625 ps changes the final field by less than 10⁻¹² RMS on this grid. This checks time integration only. Field error and sign agreement describe one pulse and have no effect on rankings.','双精度投影 RK4 的 10 ns 参考终态平均 mₓ 为 +0.972563。将步长从 0.125 ps 减半到 0.0625 ps，两组终态在同一网格上的矢量均方根差小于 10⁻¹²。这项检查仅检验时间积分。场误差和方向一致次数只描述本次脉冲，均不影响排名。')+'</p>';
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
 for(const m of Object.values(book))if(m.d==='cost')m.neutral=true;
 add('cost','seconds',t('Total time','总耗时'),t('Three passes each return 1,024 complete 128 × 32 terminal fields to the host. Rank by the unrounded median time in seconds, shortest first.','每轮共 1,024 个 128 × 32 完整终态传回主机。按三轮总秒数的中位数升序排列，排序前不舍入。'),' s');
 add('cost','fields_per_s',t('Throughput','吞吐量'),t('Divide 1,024 endpoints on the 128 × 32 grid by the median pass time. This expresses the same measurement as a rate.','1,024 个 128 × 32 终态除以一轮总耗时的中位数，表示每秒能交付的终态数。'),t(' fields/s',' 场/秒'));
 add('cost','batch',t('Batch size','每批条数'),t('The number of requests processed together in one model batch. All 1,024 requests are evaluated.','模型每批同时处理的请求数。每轮实际完成 1,024 个请求。'),'',true);
 add('cost','streams',t('CUDA streams','并行流数'),t('Independent queues on one GPU. Two streams can overlap transfers and computation using separate buffers.','同一张显卡上的独立执行队列。双流使用独立缓冲区，让数据传输和计算有机会重叠。'),'',true);
 add('cost','error',t('Field RMS','终态误差 E'),t('Compare each of the 1,024 final fields to the same double-precision reference. Take the square root of the mean squared vector difference over requests and cells. Lower is better.','将 1,024 个终态分别与同一个双精度参考场比较。对全部请求和格点取矢量差的模平方均值，再开方。越小越好。'),'',true);
 add('cost','agree',t('Sign matches','方向一致'),t('Count predictions with the same sign of spatially averaged mₓ as the reference at 10 ns. The reference stays positive. All requests repeat one physical condition.','统计 10 ns 终态中，空间平均 mₓ 与参考解同号的次数。参考解保持正向。全部请求来自相同的物理条件。'),' / 1,024',true);
 add('cost','mean_mx',t('Mean mₓ','平均 mₓ'),t('Mean x component across all cells and all 1,024 predictions. The reference is +0.972563.','跨全部格点及 1,024 个终态的平均 x 分量。参考值为 +0.972563。'),'',true);
 return book;
}
