'use strict';
const $ = id => document.getElementById(id);
const repo = 'https://github.com/renjietong1215-gif/magbench-site';
const kit = (location.protocol==='file:'?'https://renjietong1215-gif.github.io/magbench-site/':'')+'downloads/magbench-mb9-v1.zip';
const imported = [];
let zh = false, filter='all', mode='score', page='', timer;
try {zh=localStorage.getItem('mb-language')==='zh'} catch {}
const t = (en,cn) => zh?cn:en;
const esc = s => String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const symbols = {
  terminal:'<path d="m5 6 6 6-6 6m8 0h6"/>',
  book:'<path d="M12 6c-3-2-7-2-10-1v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14"/>',
  file:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8m-8 4h6"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V3H3v12h2"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  import:'<path d="M12 16V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/>',
  download:'<path d="M12 3v13m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  globe:'<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.2" ry="9.5"/><path d="M3 12h18"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.3"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  more:'<path d="m9 6 6 6-6 6"/>',
  menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',
  all:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  film:'<path d="m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  spin:'<ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(-32 12 12)"/><ellipse cx="12" cy="12" rx="4.5" ry="10" transform="rotate(-30 12 12)"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>',
  wall:'<path d="M2 18h4c6 0 6-12 12-12h4M2 6h4c6 0 6 12 12 12h4M12 2v2m0 16v2"/>',
  chart:'<path d="M5 20v-8M12 20V4M19 20V9" stroke-width="3"/>',
  github:'<path fill="currentColor" stroke="none" d="M12 .7a11.5 11.5 0 0 0-3.63 22.41c.57.1.78-.25.78-.55v-2.14c-3.2.69-3.87-1.35-3.87-1.35-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.16.08 1.76 1.19 1.76 1.19 1.02 1.75 2.69 1.24 3.35.95.1-.74.4-1.25.73-1.54-2.55-.29-5.23-1.28-5.23-5.69 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .96-.31 3.16 1.17a11 11 0 0 1 5.75 0c2.19-1.48 3.16-1.17 3.16-1.17.62 1.58.23 2.75.11 3.04a4.44 4.44 0 0 1 1.18 3.08c0 4.42-2.69 5.39-5.25 5.68.42.36.78 1.06.78 2.14v3.14c0 .31.21.66.79.55A11.5 11.5 0 0 0 12 .7Z"/>'
};
const icon = (key,n=18) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${symbols[key]}</svg>`;
const systems=['all','film','spin','wall'];
function sys(k) {return ({all:t('All systems','全部体系'),film:t('Thin film','薄膜'),spin:t('Thermal spin','热自旋'),wall:t('Domain wall','畴壁')})[k]}
function task(n) {
  const q = window.baselines[0].results[n-1];
  const cn=['能量损失','无阻尼进动','自重启','漂移与扩散','平衡磁化率','纵向弛豫','边缘倾斜','畴壁宽度','畴壁迁移率'];
  const descriptions=[
    t('How much energy is lost between successive observations? Compare the four energy drops at 0, 5, 50, 250 and 500 ps. The relative profile error must stay within 10% and the largest rise in reduced energy within 0.001.','比较 0、5、50、250、500 ps 之间四段的能量损失。损失曲线相对误差不超过 10%，约化能量的最大回升不超过 0.001。'),
    t('With damping set to zero, compare motion along the initial torque at 5 and 50 ps. Allow 10% relative error in this signed projection and at most 0.001 reduced energy drift through 500 ps.','阻尼置零，比较 5 和 50 ps 时沿初始转矩的有符号投影。投影相对误差限为 10%，至 500 ps 的约化能量漂移不超过 0.001。'),
    t('Compare one 500 ps prediction with two successive 250 ps predictions. Check how far each state moves from the initial magnetization, including the midpoint and the gap between the two paths. Each relative tolerance is 10%.','比较一次 500 ps 与两次 250 ps 的预测。检查中点和两条路径终点相对初态的去相关量，以及两路径的闭合误差。四项相对容差均为 10%。'),
    t('Estimate motion in the tangent plane at 25, 50 and 100 fs from 1,024 samples per input. Compare the drift velocity and diffusion coefficient with the short-time sLLG predictions. Tolerances are 20% and 10%.','每个输入抽样 1,024 次，在 25、50、100 fs 估计切平面内的运动。对照随机 LLG 方程的短时预测，漂移速度和扩散系数相对容差分别为 20% 和 10%。'),
    t('At 150 K, combine three fields into one condition. Check zero-field mean and variance, the finite-field slope and its consistency with fluctuations after 250 ps. Each tolerance is three standard errors.','150 K 下把三个外场合成一个条件。在 250 ps 检查零场均值和方差、有限场磁化率及涨落响应关系，各分量容差为三倍标准误。'),
    t('Start at each pole of a uniaxial spin. At 500 and 1,000 ps, compare both longitudinal means with moments from Brown’s equation at three barrier heights. Both poles must lie within three standard errors.','分别从单轴自旋的两极出发。在三个势垒高度下，比较 500 和 1,000 ps 的纵向均值与 Brown 方程的矩。两极的偏差都须在三倍标准误内。'),
    t('For nonzero interfacial DMI, extrapolate each edge of the zero-field profile at 1 ns. The larger absolute error in the two signed normal components must be at most 0.02.','在非零界面 DMI 下，从 1 ns 零场分布外推两个端点。两端带符号法向分量的最大绝对误差不超过 0.02。'),
    t('Fit the wall core at 1 ns, including six controls with zero DMI. Require opposite polarities, a single center and at least five fit points. The inverse slope of the core profile must match within 10%.','拟合 1 ns 的壁芯，包含六个零 DMI 对照。要求两端极性正确、中心唯一且至少有五个拟合点。由壁芯斜率倒数计算的宽度相对误差不超过 10%。'),
    t('Track the center at 500 and 1,000 ps under opposite fields of ±3 mT. Compare the signed difference in velocities per field difference within 10%. An unresolved position fails the condition.','在 ±3 mT 下追踪 500 和 1,000 ps 的畴壁中心。由两速度之差与场差计算迁移率，相对容差为 10%。任一位置不可辨时该条件不通过。')
  ];
  return {...q,name:t(q.name,cn[n-1]), description:descriptions[n-1]};
}
const label = key => ({home:t('Leaderboard','排行榜'),start:t('Get started','快速接入'),tasks:t('Tasks','评测任务'),protocol:t('Protocol','评分规则'),resources:t('Resources','资源')})[key];
function chrome() {
  document.documentElement.lang=zh?'zh-CN':'en';
  $('nav').innerHTML=['home','tasks','start','protocol','resources'].map(k=>`<a href="#${k}" ${k===page?'aria-current="page"':''}>${label(k)}</a>`).join('');
  $('tools').innerHTML=`<button id="language">${icon('globe',17)} ${zh?'EN':'中文'}</button><a href="${repo}" aria-label="GitHub" target="_blank" rel="noopener">${icon('github',20)}<span>GitHub</span></a><button id="menu" aria-label="${t('Navigation','导航')}" aria-expanded="false">${icon('menu',22)}</button>`;
  $('menu').onclick=()=>{$('menu').setAttribute('aria-expanded',String($('nav').classList.toggle('open')))};
  $('language').onclick=()=>{zh=!zh;try{localStorage.setItem('mb-language',zh?'zh':'en')}catch{} render(false)};
  $('footer').innerHTML=`<span><img src="assets/mark.svg" alt="">MagBench <small>MB9-v1</small></span><div><a href="#protocol">${label('protocol')}</a><a href="#resources">${label('resources')}</a><a href="${repo}">GitHub</a></div>`;
}
const systemBadge = k => `<span class="system ${k}">${icon(k,17)}${sys(k)}</span>`;
function home() {
  $('intro').innerHTML=`<h1>MagBench<span class="version">MB9-v1</span></h1>
    <p>${t('A physics benchmark for machine learning models of magnetization dynamics.','用九项物理检验评估模型对磁化动力学的预测。')}</p>
    <div class="actions"><a class="btn primary" href="#start">${icon('terminal',20)}${t('Test your model','测试你的模型')}</a><a class="btn" href="#protocol">${icon('book',18)}${t('Read protocol','评测协议')}</a></div>`;
  $('board-top').innerHTML=`<div class="section-head"><h2>${label('home')}<button data-help="score" class="question" aria-label="${t('Explain scores','分数说明')}">${icon('info',19)}</button></h2>
  <div class="actions"><button class="btn small" data-import>${icon('import',16)}${t('Load results','导入结果')}</button>
  <button class="btn small" id="export">${icon('download',16)}${t('Export CSV','导出 CSV')}</button></div></div>
  <div class="line"><div class="filters">${systems.map(k=>`<button data-filter="${k}" aria-pressed="${filter===k}">${icon(k,17)}${sys(k)}</button>`).join('')}</div>
  <label class="metric"><select id="mode" aria-label="${t('Metric','指标')}"><option value="score">${t('Mean score','平均分')}</option><option value="pass">${t('Pass count','通过数')}</option></select>${icon('down',15)}</label></div>`;
  $('mode').value=mode;
  $('mode').onchange=e=>{mode=e.target.value;table()};
  $('export').onclick=exportResults;
  $('notes').innerHTML=`<div class="explain">${icon('info',18)}<p>${t('Select a task to compare all baselines and inspect individual conditions. Scores range from 0 to 100. Higher is better.','点击任务比较全部基线，并查看逐条件误差。分数为 0 到 100，越高越好。')} <a href="#protocol">${t('How scoring works','评分方法')}</a></p></div>
    <div class="bottom-link"><div><h2>${t('Run your own model','测试自己的模型')}</h2><p>${t('One Python function connects your model to all 235 conditions. Results stay on your device.','实现一个 Python 函数即可测完 235 个条件。结果只留在本机。')}</p></div><a href="#start" class="btn primary">${icon('terminal')}${label('start')}</a></div>`;
  table();
}
const number = x => x.toFixed(2);

function cell(r,g) {
  const v=get(r,g);
  if(!v) return `<td class="missing"><button data-help="missing" aria-label="${t('Unmeasured','缺测')}">—</button></td>`;
  const fill=mode==='score'?v.score:v.passed*100/v.count;
  return `<td data-select-model="${reports().indexOf(r)}"><button class="score" data-case="${g}" data-column="${reports().indexOf(r)}" aria-label="${esc(r.model)} G${g} ${mode==='score'?number(v.score):v.passed+'/'+v.count}"><span class="meter"><i style="width:${fill}%"></i></span><b>${mode==='score'?number(v.score):v.passed+' / '+v.count}</b></button></td>`;
}
const reports=()=>[...window.baselines,...imported];
function table() {
  const tasks=window.baselines[0].results.filter(r=>filter==='all'||r.system===filter);
  const th=(s,cn='',key='')=>`<th class="${cn}">${key?`<button class="help" data-help="${key}">${s}${icon('info',14)}</button>`:s}</th>`;
  $('score-table').innerHTML=`${imported.length?`<div class="locals">${t('Local results','本地结果')} ${imported.map((r,k)=>`<button data-remove="${k}" title="${t('Remove','移除')}">${esc(r.model)} ${icon('close',16)}</button>`).join('')}</div>`:''}
    <div class="scroll" tabindex="0"><table class="main-table">
    <thead><tr>${th(t('Task','任务'),'','task')}${th(t('System','物理体系'),'','system')}${th(t('Conditions','条件数'),'cases','count')}
    ${imported.map(r=>th(esc(r.model),'local-col')).join('')}${th(t('Physics baseline','物理基线'),'special','physics')}${th(t('Applied field','仅外场'),'','field')}${th(t('Identity','恒等预测'),'','identity')}<th></th></tr></thead>
    <tbody>${tasks.map(({gate:g,system:k,count})=>{
      const q=task(g), model=window.baselines.find((r,i)=>i>=2&&get(r,g));
      return `<tr data-gate="${g}"><td><button class="task-name" data-case="${g}"><span>G${g}</span>${q.name}</button></td>
        <td>${systemBadge(k)}</td><td class="cases">${count}</td>${imported.map(r=>cell(r,g)).join('')}
        <td class="special"><button class="physics" data-case="${g}" data-column="${reports().indexOf(model)}"><span>${model.model}</span><b>${mode==='score'?number(get(model,g).score):get(model,g).passed+' / '+count}</b></button></td>
        ${cell(window.baselines[1],g)}${cell(window.baselines[0],g)}<td>${icon('more',16)}</td></tr>`;
    }).join('')}</tbody></table></div>`;
}
function showDetails(g, selected=-1) {
  const q=task(g), open=$('details');
  const rows=reports().filter(r=>get(r,g)).sort((a,b)=>get(b,g).score-get(a,g).score);
  const active=rows.includes(reports()[selected])?reports()[selected]:rows[0];
  const cases=active.cases.filter(r=>r.gate===g).sort((a,b)=>a.score-b.score);
  open.innerHTML=`<div class="dialog-head"><div>${systemBadge(q.system)}<span class="count">${q.count} ${t(q.count===1?'condition':'conditions','个条件')}</span></div><button class="square" data-close aria-label="${t('Close','关闭')}">${icon('close',23)}</button></div>
    <div class="dialog-body"><h2 id="dialogtitle">G${g} · ${q.name}</h2><p>${q.description}</p>
    <div class="rank labels"><span>${t('Model','模型')}</span><span>${t('Mean score','平均分')}</span><span>${t('Passed','通过数')}</span></div>
    ${rows.map(r=>{const v=get(r,g);return `<button class="rank ${active===r?'chosen':''}" data-model="${reports().indexOf(r)}" data-g="${g}"><strong>${esc(r.model)}${imported.includes(r)?t(' · local',' · 本地'):''}</strong><span><i class="meter"><i style="width:${v.score}%"></i></i>${number(v.score)}</span><span>${v.passed} / ${v.count}</span></button>`}).join('')}
    ${interpretModel(active,g,cases)}
    <h3>${t('Condition details','逐条件详情')} <span>· ${esc(active.model)}</span></h3>
    ${conditionList(cases)}</div>`;
  if(!open.open) {open.showModal();open.scrollTop=0}
}

const snippet = code=>`<div class="code"><pre><code>${esc(code)}</code></pre><button data-copy aria-label="${t('Copy code','复制代码')}">${icon('copy')}</button></div>`;
const download=(url,title)=>`<a href="${url}" class="btn primary" download>${icon('download')}${title}</a>`;
const lead=(title,sub)=>`<div class="intro"><h1>${title}</h1><p>${sub}</p></div>`;
function start(){
  return lead(t('Test your model','测试你的模型'),t('Use Python 3.10 or later and NumPy. Your code, weights and predictions stay on your machine.','只需 Python 3.10 或更高版本和 NumPy。代码、权重和预测都留在你的电脑上。'))+`
  <div class="guide"><div>
  <h2>${t('Run an example','先跑一个示例')}</h2><p>${t('Download and unzip the kit. Open a terminal in the folder containing magbench and examples. The identity adapter returns the initial state for all 235 conditions.','下载并解压评测包，进入含 magbench 和 examples 的目录。恒等示例在全部 235 个条件下都返回初态。')}</p>
  <div class="actions">${download(kit,t('Evaluation kit · ZIP','评测包 · ZIP'))}<a class="btn" href="${repo}">${icon('github')}GitHub</a></div>
  ${snippet('python -m pip install -r requirements.txt\npython -m magbench examples/identity.py --out identity.json')}
  <h2>${t('Connect your predictor','对接预测函数')}</h2><p>${t('Save the following as','将下面的代码保存为')} <code>my_model.py</code>${t('. Replace the return statement with your inference call. Load the weights once, outside the function.','。把返回语句替换为你的推理调用。权重在函数外加载一次即可。')}</p>
  ${snippet('import numpy as np\n\ndef predict(m0, *, system, params, time_ps, seed, samples):\n    # Replace the identity baseline with your model.\n    return np.broadcast_to(m0, (samples, *m0.shape))')}
  <p>${t('Use the supplied seed and draw independent thermal samples. Return a real array. For PyTorch, convert the output with','使用传入的种子，独立生成热样本。返回实数数组。PyTorch 输出可用')} <code>.detach().cpu().numpy()</code>${t('.',' 转换。')} <a href="${repo}/blob/main/PROTOCOL.md">${t('Parameter dictionary','参数字典')}</a></p>
  <h2>${t('Choose a system','选择要评测的体系')}</h2>
  <div class="filters pick">${systems.map(k=>`<button data-system="${k}" aria-pressed="${k==='all'}">${sys(k)}</button>`).join('')}</div>
  <div id="command"></div><p>${t('For stochastic thin-film models, add','随机薄膜模型请加')} <code>--stochastic</code>${t(' to run the full 1,024-draw restart check. It makes 147,792 film calls. Each thermal input always requests 1,024 draws.','，对每个条件做 1,024 次重启采样，总计调用薄膜模型 147,792 次。热自旋每个输入固定抽样 1,024 次。')}</p>
  <h2>${t('Compare locally','在本地比较结果')}</h2><p>${t('Load one or more result JSON files to add them to the table. Each file is checked in your browser. Refreshing clears local results.','选择一个或多个结果 JSON 文件加入表格。浏览器在本地核对文件，刷新页面即可清空。')}</p>
  <div class="actions"><button class="btn primary" data-import>${icon('import')}${t('Load results','导入结果')}</button><a class="btn" href="reports/thermal_llg.json" download>${icon('download')}${t('Example JSON','示例 JSON')}</a><button class="btn" data-demo>${t('Try example','载入示例')}</button></div>
  </div><aside><h3>${t('Model interface','模型接口')}</h3><dl>
  <dt>m0</dt><dd>${t('Initial spin field','初始磁化场')} · (3, H, W)</dd>
  <dt>system</dt><dd>film · spin · wall</dd>
  <dt>params</dt><dd>${t('Physical inputs in SI units','国际单位制物理输入')}</dd>
  <dt>time_ps</dt><dd>${t('Prediction horizon in ps','预测时距，单位 ps')}</dd>
  <dt>seed</dt><dd>${t('Integer random seed','整数随机种子')}</dd>
  <dt>samples</dt><dd>${t('Number of predictions','请求的样本数')}</dd>
  <dt>${t('Output','输出')}</dt><dd>(samples, 3, H, W)</dd></dl><a href="#protocol">${t('Scoring protocol','评分细则')}</a></aside></div>`;
}
function command(k){
  $('command').innerHTML=snippet('python -m magbench my_model.py --system '+k+' --out result.json');
}
function tasks(){
  return lead(t('Physics tasks','物理任务'),t('Select a check for the scores, tolerance limits and per-condition errors.','选择一项检验，查看分数、容差与逐条件误差。'))+
  systems.slice(1).map((k,i)=>`<div class="task-group"><h2>${systemBadge(k)} <small>${i===1?'1 × 1':'32 × 128'}</small></h2><div>${[1,2,3].map(j=>{
    const g=3*i+j,q=task(g);
    return `<button data-case="${g}"><b>G${g} · ${q.name}</b><p>${q.description}</p></button>`;
  }).join('')}</div></div>`).join('');
}
function protocol(){
  return lead(t('Evaluation protocol','评分规则'),t('MB9-v1 measures nine observables across 235 conditions. Each test answers a different physical question.','MB9-v1 在 235 个条件下检验九个物理量，每项回答一个独立的物理问题。'))+`
  <article><h2>${t('One condition, one score','每个条件单独计分')}</h2>
  <p>${t('Divide each component error by its tolerance and call the largest ratio r. Every component must be within tolerance for the condition to pass.','将各分量误差除以对应的容差，取最大比值 r。只有每个分量都在容差内，这个条件才通过。')}</p>
  <div class="formula">${t('Score','分数')} = 100 / (1 + r) <span>${t('Pass at r ≤ 1','r ≤ 1 时通过')}</span></div>
  <p>${t('At the tolerance boundary a condition scores 50. Missing a required domain-wall feature scores zero. Invalid shapes, nonfinite values and zero vectors stop the run.','误差恰好等于容差时得 50 分。缺失必需的畴壁特征记零分。形状不符、非有限值或零向量都会中止评测。')}</p>
  <h2>${t('Read the table','怎样读表')}</h2><p>${t('The table averages scores within a task. Switch to pass counts to see how many conditions satisfied every limit. For example, a mean above 50 can include failed conditions. The tasks share inputs and have different sample counts, so we report them separately.','表中显示每项任务的平均分。切换到通过数，可以看到有多少条件满足全部容差。即使均分超过 50，也可能有条件未通过。各项任务会共用输入，样本量也不同，因此分别报告。')}</p>
  <h2>${t('What the baselines measure','基线的含义')}</h2>
  <p>${t('Identity keeps the starting magnetization. Applied field solves each spin in the external field alone. The physics column uses a different approximation for each system.','恒等预测保留初始磁化，仅外场基线只用外加磁场推进各个自旋。物理基线列按体系选用不同近似。')}</p>
  <ul><li><b>Uniform film</b> · ${t('One spin with planar demagnetization, ignoring local texture.','含平面退磁的单自旋，忽略局部纹理。')}</li>
  <li><b>Thermal LLG</b> · ${t('Stochastic Gilbert dynamics with Heun integration and thermal noise.','用 Heun 法积分带热噪声的随机 Gilbert 方程。')}</li>
  <li><b>Rigid wall</b> · ${t('An isolated, relaxed wall with steady low-field motion.','假设孤立畴壁瞬时弛豫，随后在弱场下匀速移动。')}</li></ul>
  <h2>${t('Scope and reproducibility','适用范围与复现')}</h2>
  <p>${t('MagBench supplies generated initial fields, physical inputs and numerical reference quantities. The test set is open. Scores describe these conditions and cannot establish blind generalization. Local imports are self-reported. Keep model settings fixed within each system.','MagBench 提供自主生成的初始场、物理条件和数值参考量。测试集开放，成绩仅描述这些条件下的表现，不能据此推断盲测泛化能力。本地导入的是自测结果。每个体系内请固定模型配置。')}</p>
  <div class="actions"><a class="btn primary" href="${repo}/blob/main/PROTOCOL.md">${icon('book')}${t('Full specification','完整技术规范')}</a><a class="btn" href="#tasks">${label('tasks')}</a></div></article>`;
}
function resources(){
  return lead(t('Code and data','代码与数据'),t('Download the evaluator, inspect a baseline or open its report in your browser.','下载评测程序、检查基线代码，或在本地打开结果报告。'))+`
  <div class="actions">${download(kit,t('Evaluation kit · ZIP','评测包 · ZIP'))}<a class="btn" download href="downloads/baselines.csv">${icon('download')}${t('All baselines · CSV','全部基线 · CSV')}</a></div>
  <article><h2>${t('Reproducible baselines','可复现基线')}</h2><p>${t('All five examples run on a CPU with NumPy. They require no trained weights.','五个示例都可以用 NumPy 在 CPU 上运行，无需训练权重。')}</p>
  ${window.baselines.map(r=>`<div class="resource"><b>${r.model}</b><span>${sys(r.systems.length===3?'all':r.systems[0])}</span><a href="${repo}/blob/main/examples/${r.file}.py">Python</a><a href="reports/${r.file}.json" download>JSON</a><button data-preview="${r.results[0].gate}" data-index="${window.baselines.indexOf(r)}">${t('Inspect','查看')}</button></div>`).join('')}
  <h2>${t('Contribute a model','贡献模型')}</h2><p>${t('Reproduce the run locally, then open a pull request with the adapter, environment and per-condition JSON. Include the checkpoint version, license, download link and SHA-256 digest for a learned model. Only share files you have permission to distribute.','本地复跑后，通过拉取请求提供适配器、环境与逐条件 JSON。学习模型请附权重版本、许可、下载链接和 SHA-256 校验值。仅分享有权再分发的文件。')}</p>
  <div class="actions"><a class="btn" href="${repo}/blob/main/CONTRIBUTING.md">${icon('github')}${t('Submission guide','提交指南')}</a><a class="btn" download href="downloads/model-card.json">${icon('file')}${t('Model card template','模型卡模板')}</a></div>
  <h2>${t('Physical references','物理依据')}</h2>
  <ul><li><a href="https://doi.org/10.1140/epjb/e2019-90599-6">Abert · Micromagnetics and spintronics</a></li><li><a href="https://doi.org/10.1103/PhysRev.130.1677">Brown · Thermal fluctuations of a single-domain particle</a></li><li><a href="https://doi.org/10.1103/PhysRevB.88.184422">Rohart & Thiaville · Interfacial DMI and edge canting</a></li><li><a href="https://doi.org/10.1209/0295-5075/100/57002">Thiaville et al. · Domain-wall dynamics</a></li></ul>
  <h2>${t('Model literature','模型文献')}</h2>
  <p>${t('Published methods and preprints are starting points for adapters. The table reports runs of the included examples only.','以下公开论文与预印本可供编写适配器时参考。上表只列出随评测包提供的示例实测结果。')}</p>
  <ul class="papers">${[['FLARE · arXiv v2 '+t('(preprint)','（预印本）'),'https://arxiv.org/abs/2609.34070v2'],['NeuralMAG · 2024','https://www.nature.com/articles/s42256-024-00914-7'],['MagneX · 2026','https://doi.org/10.1109/TMAG.2026.3752386'],['Schaffer–Exl AD · 2026','https://doi.org/10.1088/2632-2153/aebff4'],['CNO-FM · 2024','https://proceedings.neurips.cc/paper_files/paper/2024/hash/84e1b1ec17bb11c57234e96433022a9a-Abstract-Conference.html'],['DPOT · 2024','https://proceedings.mlr.press/v235/hao24d.html'],['FNO · 2021','https://openreview.net/forum?id=c8P9NQVtmnO'],['U-Net · 2015','https://doi.org/10.1007/978-3-319-24574-4_28']].map(([n,u])=>`<li><a href="${u}">${n}</a></li>`).join('')}</ul></article>`;
}

function notice(message){
  const e=$('notice');clearTimeout(timer);e.textContent=message;e.hidden=false;
  timer=setTimeout(()=>{e.hidden=true},5500);
}
$('importer').onchange=async function(){
  const files=[...this.files];this.value='';
  try{
    if(!files.length)return;
    if(files.length+imported.length>8||files.some(f=>f.size>2e6))throw Error(t('Use up to 8 local reports, each under 2 MB.','最多同时比较 8 份报告，每份不超过 2 MB。'));
    const fresh=[];
    for(const f of files){
      const r=validReport(JSON.parse(await f.text()),window.baselines[0],t);
      const name=r.model;
      for(let i=2;[...reports(),...fresh].some(v=>v.model===r.model);i++)r.model=name+' ('+i+')';
      fresh.push(r);
    }
    loadReports(fresh);

    notice(t('Loaded locally. Refresh to clear.','已在本地载入，刷新页面即可清空。'));
  }catch(e){notice(e instanceof SyntaxError||e instanceof TypeError?t('Choose a JSON report from the Python evaluator.','请选择评测器生成的 JSON 报告。'):e.message)}
};
function loadReports(fresh){
  imported.push(...fresh);filter='all';
  if(page==='home'){home();$('leaderboard').scrollIntoView()}else location.hash='leaderboard';
}
function exportResults(){
  const rows=[['protocol','model','source','system','gate','mean_score','passed','conditions','film_sampling']];
  for(const r of reports())for(const q of r.results)if(filter==='all'||filter===q.system)
    rows.push(['MB9-v1',r.model,imported.includes(r)?'local':'baseline',q.system,'G'+q.gate,q.score,q.passed,q.count,q.system==='film'?r.film_sampling:'']);
  const csv=rows.map(a=>a.map(x=>'"'+(/^\s*[=+@-]/.test(x)?"'":'')+String(x).replace(/"/g,'""')+'"').join(',')).join('\r\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
  a.download='magbench-'+filter+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
const dialog=$('details');
document.addEventListener('click',async e=>{
  const b=e.target.closest('button,a,tr[data-gate],canvas[data-help]');
  if(!b)return;
  const d=b.dataset;
  if(b.tagName==='A'){$('nav').classList.remove('open');$('menu').setAttribute('aria-expanded','false')}
  if(d.close!==undefined)dialog.close();
  if(d.help)showHelp(d.help);
  if(d.import!==undefined)$('importer').click();
  if(d.demo!==undefined){
    if(imported.length>=8){notice(t('Remove a local result to try the example.','请先移除一个本地结果。'));return}
    const r=validReport(window.baselines.find(v=>v.file==='thermal_llg'),window.baselines[0],t);
    r.model=t('Thermal LLG demo','热自旋示例')+' · '+(imported.length+1);
    loadReports([r]);filter='spin';
    notice(t('Example loaded locally.','已在本机载入示例。'));
  }
  if(d.remove!==undefined){imported.splice(+d.remove,1);table()}
  if(d.filter){filter=d.filter;document.querySelectorAll('[data-filter]').forEach(el=>el.setAttribute('aria-pressed',el===b));table()}
  if(d.system){command(d.system);document.querySelectorAll('[data-system]').forEach(el=>el.setAttribute('aria-pressed',el===b))}
  if(d.gate||d.case){
    const g=+(d.gate||d.case);
    const column=d.column??e.target.closest('[data-select-model]')?.dataset.selectModel;
    const model=column===undefined?window.baselines.findIndex((r,i)=>i>=2&&get(r,g)):Number(column);
    showDetails(g,model);
  }
  if(d.preview)showDetails(+d.preview,+d.index);
  if(d.model!==undefined){showDetails(+d.g,+d.model);dialog.querySelector('.chosen').focus({preventScroll:true})}
  if(d.copy!==undefined){
    try{await navigator.clipboard.writeText(b.previousElementSibling.textContent);b.innerHTML=icon('check');setTimeout(()=>b.innerHTML=icon('copy'),1600)}
    catch {const range=document.createRange();range.selectNodeContents(b.previousElementSibling);getSelection().removeAllRanges();getSelection().addRange(range);notice(t('Code selected. Use your copy shortcut.','已选中代码，请使用复制快捷键。'))}
  }
});
dialog.addEventListener('click',e=>{if(e.target===dialog){
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
}});
function render(scroll=true){
  const route=location.hash.slice(1);
  const pages={tasks,start,protocol,resources};
  page=Object.hasOwn(pages,route)?route:'home';
  if(dialog.open)dialog.close();
  document.title='MagBench · '+(page==='home'?t('Magnetization dynamics benchmark','磁化动力学基准'):label(page));
  chrome();
  $('home').hidden=page!=='home';$('page').hidden=page==='home';
  if(page==='home')home();
  else {$('page').innerHTML=pages[page]();if(page==='start')command('all')}
  if(scroll) {
    if(route==='leaderboard')$('leaderboard').scrollIntoView();
    else window.scrollTo(0,0);
  }
}
addEventListener('hashchange',()=>render());
render();
