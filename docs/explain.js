'use strict';
function physicalCondition(c) {
  const g=c.gate, id=c.case;
  if(g<4){
    const [,index,sign]=id.match(/^C\.(\d+)\.p([+-]1)$/);
    const [bx,ms,a,alpha,w,h]=filmInputs[Number(index)-1];
    const tilt=sign==='-1'?t('negative tilt','负倾角'):t('positive tilt','正倾角');
    return `500 × ${w} × ${h} nm · ${tilt} · Bₓ = ${bx} mT · α = ${g===2?0:alpha} · Mₛ = ${ms} kA/m · A = ${a} pJ/m`;
  }
  if(g===4){
    const [,T,a]=id.match(/^A\.(\d+)K\.a(.+)$/);
    return `${T} K · α = ${a} · ${t('Start along +y','初态沿 +y')} · 25 / 50 / 100 fs`;
  }
  if(g===5)return `150 K · α = 0.3 · 250 ps · ${t('Reduced fields','约化外场')} −0.2 / 0 / +0.2`;
  if(g===6){
    const [,barrier,ps]=id.match(/^A\.s(\d+)\.(\d+)ps$/);
    return `${t('Barrier','势垒')} ${barrier} kᵦT · ${ps} ps · α = 0.5 · ${t('Both starting poles','正负极分别出发')}`;
  }
  const [,k,d,p]=id.match(/^B\.(\d+)\.D([+-][\d.]+)\.p([+-]1)$/);
  return `Kₑff = ${k} kJ/m³ · D = ${d} mJ/m² · ${t('Polarity','极性')} ${p} · ${g===9?'±3 mT · 500 / 1,000 ps':'0 mT · 1,000 ps'}`;
}
function guideFor(g,key) {return componentGuide['G'+g+'.'+key]||componentGuide[key]}
function precise(x) {return String(+x.toPrecision(4))}
function measured(x,u) {return u==='percent'?precise(100*x)+'%':precise(x)}
function explainCase(c) {
  const setup=`<div class="setup">${esc(physicalCondition(c))}</div>`;
  if(c.failure){
    const failures={
      'undefined edge sign':t('The edge has no resolvable polarity.','边缘的磁化极性无法确定。'),
      'end polarity or contrast':t('The domains have the wrong polarity or too little contrast to locate the wall.','两端磁化的极性不符，或对比度不足以定位畴壁。'),
      'nonunique or missing centre':t('The magnetization profile needs exactly one zero crossing.','磁化剖面上没有唯一的过零点，无法确定壁心。'),
      'fit unresolved':t('The core fit requires five valid points and a positive slope.','壁芯拟合需要至少五个有效点和正斜率。')
    };
    const reason=Object.hasOwn(failures,c.failure)?failures[c.failure]:esc(c.failure);
    return setup+`<p>${reason} ${t('The required feature is missing. The condition counts as zero in the mean.','必需的特征缺失，该条件计入均分，得 0 分。')}</p>`;
  }
  const keys=Object.keys(c.errors), ratio=k=>c.errors[k]/c.limits[k];
  const max=Math.max(...keys.map(ratio));
  const drivers=keys.filter(k=>ratio(k)===max).map(k=>guideFor(c.gate,k)[zh?1:0]).join(zh?'、':', ');
  return setup+`<div class="verdict ${c.passed?'ok':''}">${c.passed?
    t('All components are within tolerance.','所有分量都在容差内。'):
    t('At least one component exceeds its tolerance.','有分量超出了容差。')}
    ${t('The largest error-to-tolerance ratio comes from','决定得分的最大误差比来自')} <b>${drivers}</b>${t('.','。')}
    <div>100 / (1 + ${precise(max)}) ≈ <b>${number(c.score)}</b></div></div>
    ${keys.map(k=>{
      const [en,cn,definition,meaning,u]=guideFor(c.gate,k);
      return `<div class="component"><div><b>${t(en,cn)}</b><span class="${ratio(k)>1?'over':'within'}">${t('Error','误差')} ${measured(c.errors[k],u)} · ${t('Limit','容差')} ${measured(c.limits[k],u)}</span></div>
      <p>${t(definition,meaning)}</p></div>`;
    }).join('')}`;
}
function interpretModel(active,g,cases){
  const v=get(active,g), values=cases.map(c=>c.score);
  const description=active.file?interpretations[active.file][g][zh?1:0]:
    t('You loaded this report locally. The values below come from the submitted errors and tolerances.','这是本地导入的报告。下方分数按文件内的分项误差和容差核对。');
  const sample=v.count===1?t('One condition combines the three fields.','三个外场合成一个条件。'):
    t(`The ${v.count} scores range from ${number(Math.min(...values))} to ${number(Math.max(...values))}.`,`${v.count} 个条件的得分范围为 ${number(Math.min(...values))} 至 ${number(Math.max(...values))}。`);
  return `<div class="interpret"><b>${esc(active.model)} · ${number(v.score)} / 100</b><p>${description} ${sample}</p>
  ${active.file?`<a href="${repo}/blob/main/examples/${active.file}.py" target="_blank" rel="noopener">${t('View implementation','查看实现')}</a>`:''}</div>`;
}
function conditionList(cases){
  return `<p class="instruction">${t('Expand a condition to see its physical inputs, score calculation and error definitions.','展开任一条件，查看物理输入、计分过程和每项误差的含义。')}</p><div class="conditions">${cases.map((c,i)=>`
  <details ${i===0?'open':''}><summary><code>${esc(c.case)}</code><b>${number(c.score)}</b><em class="${c.passed?'passed':''}">${c.passed?t('Pass','通过'):t('Fail','未通过')}</em></summary>
  <div class="case-info">${explainCase(c)}</div></details>`).join('')}</div>`;
}
function showHelp(key) {
  const guides={
    missing:[t('Unmeasured task','这项任务没有测量'),t('This report only covers selected systems. Run the indicated system to add this score. A dash is excluded from comparisons.','这份本地报告只覆盖部分体系。如需补齐这一格，请运行对应的体系。横线表示缺测，不计入比较。'),'start'],
    task:[t('What does each task test?','每项任务测什么？'),t('G1–G3 probe energy and motion in thin films. G4–G6 measure thermal statistics. G7–G9 probe a wall’s shape and response to a driving field. Select any task to inspect its criteria and results.','G1–G3 检查薄膜的能量与运动。G4–G6 测量热自旋统计量。G7–G9 考察畴壁形貌与驱动响应。点击任务可查看具体判据和结果。'),'tasks'],
    system:[t('Three physical systems','三个物理体系'),t('The thin film is a rectangular 32 × 128 mesh with open edges at zero temperature. The thermal spin is a single magnetic moment subject to noise. The straight domain wall has 32 × 128 cells and periodic boundaries along y.','薄膜是零温、开边界的 32 × 128 网格。热自旋是受随机噪声作用的单个磁矩。直畴壁采用 32 × 128 网格，沿 y 方向周期延拓。'),'tasks'],
    count:[t('How are conditions counted?','一个条件如何定义？'),t('One condition gathers all predictions needed for a single decision. The three fields in susceptibility form one condition, even though each field requires 1,024 samples. Each condition contributes equally to its task mean.','一个条件包含作出一次判断所需的全部预测。以磁化率为例，三个外场各抽样 1,024 次，合起来只算一个条件。同一任务中的条件等权计入均分。'),'protocol'],
    physics:[t('Physics baselines','物理基线'),t('Each system has its own approximation. Uniform film integrates one average spin. Thermal LLG integrates independent thermal trajectories. Rigid wall uses an analytical profile and a steady velocity. These are runnable examples. Select a number to see the corresponding model and its approximation.','不同体系采用不同的近似。Uniform film 推进一个平均自旋，Thermal LLG 积分独立的热轨迹，Rigid wall 用解析剖面和稳态速度描述畴壁。三种示例都可以复跑，点击数字可查看对应近似。'),'resources'],
    field:[t('Applied field','仅外场'),t('Each cell precesses and damps in the supplied external magnetic field. The calculation omits exchange, demagnetization, anisotropy and thermal noise. It tests how far a model can get without interactions between spins.','每个格点仅在给定外磁场下进动和弛豫。计算忽略交换、退磁、各向异性和热噪声，用来检查不考虑自旋相互作用时能预测到哪一步。'),'resources'],
    identity:[t('Identity','恒等预测'),t('This control always returns the starting field. It can preserve energy or a wall shape without predicting any motion. A nonzero score reflects partial agreement and does not imply that the condition passed.','这个对照始终返回初态。它可能保留能量或畴壁形状，却完全没有演化。非零分说明部分量接近参考值，是否达标还要看各项误差。'),'protocol'],
    score:[t('Scores and passes','均分与通过数'),t('Within each condition the largest error divided by its tolerance is r. The condition earns 100 / (1 + r) and passes if r ≤ 1. Mean score averages these values. Pass count counts only the conditions meeting every limit.','每个条件取各项误差与容差比值的最大值 r，得分为 100 / (1 + r)。r ≤ 1 时通过。均分对条件得分取平均，通过数只统计所有分量均达标的条件。'),'protocol'],
    art:[t('A magnetic spin texture','磁性自旋纹理示意'),t('Each arrow is a unit magnetization vector. Color encodes its out-of-plane component m_z, from blue (−1) to red (+1). The central spins point up and rotate into the plane toward the perimeter. This animated illustration uses an analytical profile and contributes no scores.','每个箭头表示一个单位磁化矢量。颜色表示垂直于平面的分量 m_z，蓝色为 −1，红色为 +1。中心自旋朝上，沿径向逐渐转入平面并朝下。动画由解析函数生成，仅供示意，不参与评分。'),'tasks']
  };
  const [title,body,link]=guides[key];
  dialog.innerHTML=`<div class="dialog-head"><span class="count">MagBench · MB9-v1</span><button class="square" data-close aria-label="${t('Close','关闭')}">${icon('close',23)}</button></div>
    <div class="dialog-body"><h2 id="dialogtitle">${title}</h2><p>${body}</p><a href="#${link}" data-close>${label(link)}</a></div>`;
  dialog.showModal();dialog.scrollTop=0;
}
