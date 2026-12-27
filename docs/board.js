'use strict';
let view='summary',sortKey='throughput',passMode=false;
const checkpoints = n=>window.weights.filter(w=>w.model===n);
const release=()=>repo+'/releases/download/p2-v2/';
const methodPaper=n=>`<a class="paper" href="${window.methodInfo[n].paper}" target="_blank" rel="noopener">${t('Paper','论文')}${window.methodInfo[n].preprint?t(' · preprint',' · 预印本'):''} ↗</a>`;
const scoreKeys=()=>['quality',...physical];
const metricsOf=d=>Object.values(metricBook()).filter(x=>x.d===d);
function fmtValue(k,v){
 if(v==null)return '—';
 if(k==='seconds')return v.toFixed(4)+' s';
 if(['batch','streams','agree'].includes(k))return v.toFixed(0)+metricBook()[k].unit;
 if(scoreKeys().includes(k))return number(v);
 const x=metricBook()[k];
 if(['dual_accuracy','mean_accuracy','coverage'].includes(k))return (100*v).toFixed(3)+'%';
 return v.toFixed(rules.digits(k))+x.unit;
}
function groupKeys(d){
 if(d==='summary')return ['throughput','angle'];
 if(d==='speed')return speedKeys;
 if(d==='quality')return ['quality',...physical];
 if(d==='cost')return ['seconds',...metricsOf(d).map(x=>x.key).filter(k=>!pulseKey(k))];
 if(d==='controls'||d==='physics')return Array.from({length:9},(_,i)=>(passMode?'passG':'G')+(i+1));
 return metricsOf(d).map(v=>v.key);
}
const pulseKey=k=>speedKeys.includes(k)||k==='mean_mx';
const isHigher=k=>k==='fields_per_s'||scoreKeys().includes(k)||rules.high(k);
const isNeutral=k=>!!metricBook()[k]?.neutral;
const displayTitle=k=>dimTitle(k)||metricBook()[k].title;
const direction=k=>isNeutral(k)?'':isHigher(k)?'↑':'↓';
const raw=(n,k)=>scoreKeys().includes(k)?totals[n][k]:runs[n][k];
function sortedRows(k){
 if(['seconds','fields_per_s'].includes(k))return ranked.map(r=>({n:r.name,rank:r.rank}));
 const v=n=>scoreKeys().includes(k)?+raw(n,k).toFixed(2):rules.rounded(raw(n,k),k);
 const order=names.slice().sort((a,b)=>(v(b)-v(a))*(isHigher(k)?1:-1));
 return order.map((n,i)=>({n,rank:1+order.findIndex(m=>v(m)===v(n))}));
}
function weightList(n){
 const items=checkpoints(n);
 if(!items.length)return `<p class="muted">${t('Fine-tuned checkpoint unavailable for redistribution. The measured run is included in the table.','微调权重的再分发许可尚未确认。榜单保留该次实测结果。')}</p>`;
 return `<div class="file-grid">${systems.slice(1).map(s=>{
   const w=items.find(w=>w.system===s);
   return `<div><a class="file-link" href="${release()+w.file}" download><span>${icon('download',16)} ${sys(s)}</span><small>${(w.bytes/1e6).toFixed(2)} MB</small></a>
    <details><summary>${w.file} · SHA-256</summary><code>${w.sha256}</code><small>${w.tensors} ${t('tensors','个张量')}</small></details></div>`;
 }).join('')}</div>`;
}
function weightPage(){
 return lead(t('Reference weights','参考权重'),t('These PyTorch weights are for the six evaluation dimensions and the 128 × 32 pulse experiment. Select a method and system to download its state dictionary.','这里的参考权重用于六维评测和 128 × 32 脉冲计时。请选择方法和物理体系，下载对应的 PyTorch 状态字典。'))+
 `<div class="actions"><a class="btn" href="downloads/weights.json" download>${icon('file')}${t('Manifest','文件清单')} · JSON</a>
 <a class="btn" href="${release()}SHA256SUMS">${icon('download')}SHA256SUMS</a><a href="NOTICES.txt">${t('Notices','版权声明')}</a></div>
 <div class="weight-list">${names.map((n,i)=>`<section><div class="method-line"><button class="model-link" data-run="${i}">${methodName(n)} ${icon('more',15)}</button>${methodPaper(n)}</div>
 ${weightList(n)}</section>`).join('')}</div>
 <article><h2>${t('Run a downloaded checkpoint','运行下载的权重')}</h2>
 <p>${t('Unzip the evaluation kit. Run these commands in its root folder. The downloader checks the file size and SHA-256 against the included manifest.','解压评测包，在根目录运行以下命令。下载工具会按包内清单校验文件大小和 SHA-256。')}</p>
 ${download(kit,t('Evaluation kit','评测包'))}
 ${snippet('python -m pip install -r requirements.txt "torch>=2.6"\npython tools/fetch_weights.py fno film\npython -m magbench examples/reference.py --system film --name FNO --out fno.json')}
 <p>${t('The bundled runners support FNO, U-Net, FLARE, MagneX, NeuralMAG and AD. Select a runner with MAGBENCH_MODEL. Device, precision and noise streams can change results.','内置推理适配器支持 FNO、U-Net、FLARE、MagneX、NeuralMAG 和 AD。通过 MAGBENCH_MODEL 选择。设备、数值精度和随机流可能影响结果。')}</p>
 <details><summary>${t('Time FLARE on the 128 × 32 film','在 128 × 32 薄膜上复测 FLARE')}</summary>
 <p>${t('The fused kernel requires nvcc. The runner checks every endpoint against the base implementation. It reports a time only if all 1,024 outputs match byte for byte in all three passes.','融合算子需要 nvcc。使用下载的薄膜权重。三轮的每个终态都与基础实现逐字节核对，全部通过才会输出用时。')}</p>
 ${snippet('python tools/fetch_weights.py flare film\npython tools/flare_pulse.py --batch 128 --streams 4 --graph --variant fuse --out flare-pulse.json')}</details>
 ${snippet('import torch\nstate = torch.load("weights/fno-film.pt", map_location="cpu", weights_only=True)\n# With a matching model instance\nmodel.load_state_dict(state, strict=True)\nmodel.eval()')}</article>`;
}
function pop(title,content,tag='MagBench'){
 dialog.innerHTML=`<div class="dialog-head"><span class="count">${tag}</span><button class="square" data-close aria-label="${t('Close','关闭')}">${icon('close',23)}</button></div>
 <div class="dialog-body"><h2 id="dialogtitle">${title}</h2>${content}</div>`;
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
}
function subBreakdown(n,d){
 const data=runs[n], book=metricBook();
 return `<p>${dimText(d)}</p><div class="stat-list">${rules.groups[d].map(group=>group.map(k=>`<button data-raw="${k}" data-idx="${names.indexOf(n)}"><span>${book[k].title} ${direction(k)}</span><b>${fmtValue(k,data[k])}</b><em>${number(rules.points(data,k))} ${t('pts','分')} ›</em></button>`).join('')).join('')}</div>`;
}
function showDimension(n,d){
 const value=totals[n][d];
 pop(`${dimTitle(d)} · ${number(value)}`,
 `<div class="interpret"><b>${methodName(n)} · ${number(value)} × ${shareLabel(d)} = ${number(value*qualityShare(d)/100)}</b>
 <p>${t('Contribution to physical performance. Open any row below for the raw measurement.','该维度对物理表现分的贡献。点击下方任一行可看原始测量。')}</p></div>
 ${subBreakdown(n,d)}<p>${rubric()}</p>
 <div class="actions"><button class="btn small" data-run="${names.indexOf(n)}">${methodName(n)}</button><a class="btn small" data-close href="#rank-${d}">${t('Compare models','比较模型')}</a></div>`,methodName(n));
}
function showRun(n,onlyWeights=false){
 const info=window.methodInfo[n],row=totals[n];
 const files=`<h3>${label('weights')}</h3>${weightList(n)}<a href="#weights" data-close>${t('Download guide and checksums','下载说明及校验值')} →</a>`;
 const stats=`<h3>${dimTitle('speed')}</h3>${pulseDetail(n)}
  <h3>${dimTitle('quality')} · ${number(row.quality)} / 100</h3>
 <div class="stat-list"><div><span>${t('Dimension','维度')}</span><span>${t('Points × weight','得分 × 权重')}</span><span>${t('Contribution','贡献')}</span></div>
 ${physical.map(d=>`<button data-part="${d}" data-idx="${names.indexOf(n)}"><span>${dimTitle(d)}</span><b>${number(row[d])} × ${shareLabel(d)}</b><em>${number(row[d]*qualityShare(d)/100)} ›</em></button>`).join('')}</div>
 <p>${t('Select a dimension to inspect its measurements. Contributions use unrounded scores.','点击维度查看实测指标。各项贡献按未舍入分数计算。')}</p>`;
 pop(methodName(n),`<p>${zh?info.zh:info.en} ${methodPaper(n)}</p>${onlyWeights?files+stats:stats+files}`,dimTitle('speed')+' #'+ranked[names.indexOf(n)].rank+' · '+dimTitle('quality')+' #'+qualityRanks.find(r=>r.name===n).rank);
}
function operatorNote(o){
 if(!o)return '';
 const msg=o.applied?t('The 128 × 32 timing uses the optimized run on the same H200.','128 × 32 实验采用同一张 H200 上优化后的计时。'):
 t('The paired test is shown separately. The 128 × 32 timing uses the original same-card run.','配对测试单独展示。128 × 32 实验沿用八个模型同卡复测的原始时间。');
 return `<details class="operator"><summary>${t('Operator comparison','算子对照')} · ${(o.base/o.optimized).toFixed(2)}×</summary>
 <p>${t('An additional operator sweep compared two streams with four streams and fused kernels. The two configurations ran in alternating order on one H200. The weights, ten Heun steps per segment and random draws were fixed. Every delivered endpoint matched byte for byte.','本次追加的算子复测在同一张 H200 上交替运行双流配置和四流融合配置。固定权重、每段 10 步 Heun 和随机输入。全部交付的终态逐字节一致。')} ${msg}</p>
 <p>${t('Paired medians','配对计时中位数')} · ${o.base.toFixed(6)} s → ${o.optimized.toFixed(6)} s</p>
 <p>${t('Base','基础实现')} · ${o.control_trials.map(x=>x.toFixed(6)).join(' / ')} s<br>
 ${o.variant} · ${o.candidate_trials.map(x=>x.toFixed(6)).join(' / ')} s</p>
 ${snippet('python tools/flare_pulse.py --graph --batch '+o.batch+' --streams '+o.streams+' --variant '+o.variant+' --out flare-pulse.json')}</details>`;
}
function pulseDetail(n){
 const r=runs[n],i=names.indexOf(n);
 const mode={graph:'CUDA Graph',static:t('Static','固定形状'),eager:t('Eager','即时执行')}[r.kind];
 return `<div class="interpret"><b>${r.seconds.toFixed(5)} s · ${fmtValue('fields_per_s',r.fields_per_s)}</b>
 <p>${t('Three complete passes in execution order','按执行顺序列出三轮总耗时')}<br>${r.trials.map(x=>x.toFixed(6)+' s').join('　·　')}</p></div>
 <h3>${t('Single GPU execution','单卡执行方式')}</h3>
 <p>${mode} · ${t('Batch','每批')} ${r.batch} · ${r.streams} ${t('CUDA stream(s)','条 CUDA 流')} · ${t('Peak reserved memory','峰值预留显存')} ${r.reserved_MiB.toFixed(0)} MiB</p>
 <p>${t('Configurations timed in the tuning sweep','完成调优计时的配置数')} ${r.candidates} · ${t('Largest first-batch RMS difference from eager execution','各轮首批与原始实现的最大均方根差')} ${r.eager_rms===0?'0':r.eager_rms.toExponential(2)}</p>
 ${operatorNote(r.operator)}
 <h3>${t('Physical check at 10 ns','10 ns 物理核对')}</h3>
 <p>${t('Reference mean mₓ is +0.972563. These measurements use all 1,024 fields of the last pass.','参考终态的平均 mₓ 为 +0.972563。以下结果使用最后一轮的全部 1,024 个场。')}</p>
 <div class="stat-list">${['mean_mx','error','agree'].map(k=>`<button data-raw="${k}" data-idx="${i}"><span>${displayTitle(k)}</span><b>${fmtValue(k,r[k])}</b><em>›</em></button>`).join('')}</div>
 <details><summary>${t('Workload and reference solution','测试条件与参考解')}</summary>${pulseProtocol()}</details>`;
}
function pulseMetric(k,n,local){
 const q=metricBook()[k];
 let body=`<p>${q.explain}</p>`;
 if(local){
   body+=`<div class="interpret"><b>${esc(n)} · ${fmtValue(k,local.values[k])}</b><p>${t('Self-reported timing on local hardware. Excluded from the reference ranking.','本地硬件自测结果，未计入公开排名。')}</p></div>`;
 }else if(n){
   body+=pulseDetail(n);
 }else{
   body+=`<div class="stat-list">${names.map((model,i)=>`<button data-raw="${k}" data-idx="${i}"><span>${methodName(model)}</span><b>${fmtValue(k,runs[model][k])}</b><em>›</em></button>`).join('')}</div>${pulseProtocol()}`;
 }
 const link=n&&!local?`<button class="btn small" data-run="${names.indexOf(n)}">${methodName(n)} · ${label('weights')}</button>`:'';
 pop((n?esc(local?n:methodName(n))+' · ':'')+q.title,body+`<div class="actions"><a class="btn small" href="#rank-speed" data-close>${dimTitle('speed')}</a>${link}</div>`,local?t('Local report','本地报告'):'H200 · 1,024 × 10 ns');
}

function showMetric(k,n=null,local=null){
 if(pulseKey(k))return pulseMetric(k,n,local);
 const q=metricBook()[k],d=q.d;
 const row=local?.values||runs[n],inScore=d!=='cost'&&rules.groups[d].flat().includes(k);
 const description=`<p>${q.explain}</p>${d==='cost'?'<p>'+legacyNote()+'</p>':''}`;
 let text='';
 if(!row){
   text=`<div class="stat-list">${(q.neutral?names.map(n=>({n})):sortedRows(k)).map(({n,rank})=>`<button data-raw="${k}" data-idx="${names.indexOf(n)}"><span>${rank?'#'+rank+' ':''}${methodName(n)}</span><b>${fmtValue(k,runs[n][k])}</b><em>›</em></button>`).join('')}</div>`;
 }else{
   const header=local?t('Local report','本地结果'):isNeutral(k)?'':t('Rank','排名')+' #'+sortedRows(k).find(r=>r.n===n).rank+' / 8';
   text=`<div class="interpret"><b>${esc(local?n:methodName(n))} · ${fmtValue(k,row[k])}</b><p>${header} ${inScore&&!local?' · '+t('Relative points','相对分')+' '+number(rules.points(row,k)):''}</p></div>`;
   if(d==='physics'){
     const g=+k.at(-1),q=task(g);
     const cases=(local?local.cases:runs[n].cases).filter(c=>c.gate===g).sort((a,b)=>a.score-b.score);
     text+=`<h3>${sys(q.system)} · ${t('Mean','均分')} ${number(row['G'+g])} · ${t('Passed','通过')} ${row['passG'+g]} / ${q.count}</h3>${conditionList(cases)}`;
   }else{
     text+=`<p>${d==='cost'&&local?t('Local B=1 latency includes the adapter and normalization. Hardware varies.','本机单条计时包含适配器和归一化。不同硬件下的结果仅供参考。'):dimText(d)}</p>`;
     if(d==='texture'&&row.lo!=null)text+=`<p>${t('95% interval for excess','超额误差的 95% 区间')} [${row.lo.toFixed(5)}, ${row.hi.toFixed(5)}]</p>`;
     text+=`<div class="stat-list">${metricsOf(d).filter(m=>Object.hasOwn(row,m.key)).map(m=>`<button data-raw="${m.key}" ${local?'data-local="'+imported.indexOf(local)+'"':'data-idx="'+names.indexOf(n)+'"'}><span>${m.title}</span><b>${fmtValue(m.key,row[m.key])}</b><em>›</em></button>`).join('')}</div>`;
   }
 }
 pop(q.title+' '+direction(k),description+text+`<div class="actions"><a data-close href="#rank-${d}" class="btn small">${dimTitle(d)}</a>${n&&!local?`<button class="btn small" data-run="${names.indexOf(n)}">${methodName(n)} · ${label('weights')}</button>`:''}</div>`,dimTitle(d)+' · '+(inScore?t('Scored','计入评分'):t('Diagnostic','辅助指标')));
}
function legacyNote(){
 return t('The 0.5 and 5 ns measurements are historical diagnostics. They do not affect rankings.','0.5 和 5 ns 数据为历史测试，均不影响排名。');
}
function overviewInfo(){
 return `<p>${rubric()}</p><h3><a href="#rank-speed" data-close>${dimTitle('speed')} ↗</a></h3>${pulseProtocol()}${physical.map(d=>`<h3><a href="#rank-${d}" data-close>${dimTitle(d)} · ${shareLabel(d)} ↗</a></h3><p>${dimText(d)}</p>`).join('')}
 <p>${t('These independent measurements use one fixed fit per model and system. Pretraining and supervision differ. The open evaluation is retrospective.','每种模型在每个体系固定使用一套权重独立复测。各方法的预训练和监督条件有差异。这是开放测试集上的回顾性比较。')}</p>`;
}
function validateLocal(input){
 const fail=()=>{throw Error(t('Invalid MagBench report.','这份报告未通过格式校验。'))};
 const physics=input?.protocol==='MB9-v1'?input:input?.dimensions?.physics;
 const r=physics?validReport(physics,window.baselines[0],t):{model:input?.model,results:[],cases:[],systems:[]};
 if(typeof r.model!=='string'||!r.model.trim()||[...r.model].length>64)fail();
 r.values={};
 for(const a of r.results){r.values['G'+a.gate]=a.score;r.values['passG'+a.gate]=a.passed}
 if(input.protocol==='MB9-v1')return r;
 if(input.protocol!=='MagBench-P2-v1'||!input.dimensions||!Object.keys(input.dimensions).length||input.model!==r.model)fail();
 for(const [d,row] of Object.entries(input.dimensions)){
   if(!row)fail();
   if(d==='pulse'){
     const {seconds,fields_per_s,mean_mx}=row;
     const check='error' in row||'agree' in row;
     if(check&&(!Number.isFinite(row.error)||row.error<0||row.error>2.000002||
        !Number.isInteger(row.agree)||row.agree<0||row.agree>1024))fail();
     if(Object.keys(row).length!==(check?5:3)||![seconds,fields_per_s,mean_mx].every(Number.isFinite)||
        seconds<=0||fields_per_s<=0||Math.abs(seconds*fields_per_s-1024)>1e-6||Math.abs(mean_mx)>1.000002)fail();
     Object.assign(r.values,{seconds,fields_per_s,mean_mx});
     if(check)Object.assign(r.values,{error:row.error,agree:row.agree});
     const i=input.pulse_info;
     if(Number.isInteger(i?.batch)&&i.batch>0&&1024%i.batch===0&&Number.isInteger(i.streams)&&i.streams>0&&i.batch*i.streams<=1024){
       Object.assign(r.values,{batch:i.batch,streams:i.streams});
     }
     continue;
   }
   if(!dims.includes(d))fail();
   if(d==='physics')continue;
   const keys=d==='cost'?['500ps_L1_ms','5000ps_L1_ms','E_B1']:metricsOf(d).map(m=>m.key);
   if(Object.keys(row).length!==keys.length)fail();
   for(const k of keys){
     if(!Number.isFinite(row[k])&&!(row.resolved===0&&['dual_accuracy','mean_accuracy'].includes(k)&&row[k]===null))fail();
     r.values[k]=row[k];
   }
   if(d==='symmetry'&&(row.resolved+row.unresolved!==304||row.both+row.one+row.neither!==row.resolved||Math.abs(row.coverage-row.resolved/304)>1e-8))fail();
 }
 return r;
}
function home(){
 $('intro').innerHTML=`<h1>MagBench</h1>
  <p>${t('Compare magnetization dynamics models by 60-second throughput and mean angular error on the test set.','用 60 秒吞吐量比较磁化动力学模型的速度，用测试集平均角误差衡量终态磁化场的预测精度。')}</p>
  <div class="actions"><a class="btn primary" href="#start">${icon('terminal',20)}${t('Test your model','测试你的模型')}</a><a class="btn" href="#weights">${icon('download')}${label('weights')}</a></div>`;
 table();
}
function boardHeader(){
 const summary=view==='summary',csv=view==='controls'?'baselines':view;
 const tabs={summary:'chart',quality:'spin',speed:'film'};
 return `<div class="section-head"><h2>${label('home')}<button ${summary?'data-summary-rules':'data-rules'} class="question" aria-label="${label('protocol')}">${icon('info',19)}</button></h2>
  <div class="actions"><button class="btn small" data-import title="${t('Load local results for the six dimensions or 128 × 32 timing','导入六维评测或 128 × 32 计时的本地结果')}">${icon('import',16)}${t('Load results','导入结果')}</button>
  ${view==='quality'?`<button class="btn small" data-export>${icon('download',16)}${t('Export CSV','导出 CSV')}</button>`:`<a class="btn small" download href="downloads/${csv}.csv">${icon('download',16)}${t('Export CSV','导出 CSV')}</a>`}</div></div>
  <div class="boards">${Object.entries(tabs).map(([d,symbol])=>`<a href="#rank-${d}" ${view===d?'aria-current="true"':''}>${icon(symbol,18)}${dimTitle(d)}</a>`).join('')}</div>`;
}
function table(){
 const cols=groupKeys(view);
 if(!cols.includes(sortKey))sortKey=cols[0];
 const dimensions=`<div class="filters dim-tabs">${[...physical,'cost','controls'].map(d=>`<a href="#rank-${d}" ${view===d?'aria-current="true"':''}>${dimTitle(d)}</a>`).join('')}</div>`;
 if(view==='summary'){
  $('board-top').innerHTML=boardHeader()+`
   <div class="rank-caption summary-caption"><div><b>${t('One H200','单张 H200')} · 256 × 256</b>
   <button class="text-link" data-summary-rules>${icon('info',15)} ${t('Measurement details','测量方法')}</button></div>
   <span>${t('Select a column to rank · Select a method for details','点击列名排序，点击方法查看详情')}</span></div>`;
  $('more-tests').innerHTML=`<h3>${t('Explore the six dimensions','查看六维评测')}</h3>${dimensions}`;
  return summaryTable();
 }
 $('more-tests').innerHTML='';
 const overview=['quality','speed'].includes(view),controls=view==='controls',book=metricBook();
 const order=controls?[]:sortedRows(sortKey);
 const modeSwitch=controls||view==='physics';
 $('board-top').innerHTML=boardHeader()+dimensions+`
  <div class="rank-caption"><div>${controls?t('Five analytical and numerical controls · Unranked','五个解析与数值对照 · 不参与排名'):['speed','cost'].includes(view)?`<b>${t('One H200','单张 H200')} · 128 × 32 · 1,024 × 10 ns</b> ${t('Median of three passes','三轮总耗时中位数')}`:`${t('Ranked by','排名依据')} <b>${sortKey==='quality'?t('Physics score','物理表现分'):displayTitle(sortKey)} ${direction(sortKey)}</b>`}
  <button class="text-link" ${view==='speed'?'data-pulse-info':overview?'data-rules':controls?'data-help="physics"':'data-guide="'+view+'"'}>${icon('info',15)} ${view==='speed'?t('Timing and accuracy','计时与精度说明'):t('How to read this','计分说明')}</button></div>
  ${modeSwitch?`<button class="text-link" data-toggle-pass>${passMode?t('View mean scores','查看均分'):t('View pass counts','查看通过数')} ⇄</button>`:
  view==='cost'?`<span>${legacyNote()}</span>`:!overview?`<label class="metric"><select id="sort-metric" aria-label="${t('Rank by','排名指标')}">${cols.filter(k=>!isNeutral(k)).map(k=>`<option value="${k}" ${k===sortKey?'selected':''}>${displayTitle(k)} ${direction(k)}</option>`).join('')}</select>${icon('down',15)}</label>`:`<span>${view==='speed'?t('Lower time ranks higher','用时越短，排名越高'):t('Five physical dimensions','五个物理维度')}</span>`}</div>`;
 if($('sort-metric'))$('sort-metric').onchange=e=>{sortKey=e.target.value;table()};
 const header=k=>{
   const m=book[k],a=m?.title.split(' · ');
   if(pulseKey(k)){
     const sub={seconds:t('1,024 endpoints','1,024 个终态'),fields_per_s:t('Fields / s','场 / 秒'),batch:t('Fields','场'),streams:'CUDA',error:t('Vector RMS','矢量均方根'),agree:t('mₓ sign','mₓ 同号次数')};
     return `<th class="${k==='seconds'?'active':''}"><button data-raw="${k}">${m.title} ${direction(k)}<small>${sub[k]}</small></button></th>`;
   }
   const title=overview?k==='quality'?t('Physics score','物理表现分'):dimTitle(k):m.d==='physics'?a[0]:m.d==='cost'&&a.length>1?a[1]:m.title;
   const sub=overview?k==='quality'?'100%':shareLabel(k):m.d==='physics'?a[1]:m.d==='cost'&&a.length>1?a[0]:'';
   return `<th class="${k===sortKey&&!controls?'active':''}"><button ${controls?'data-case="'+k.at(-1)+'"':m?.neutral?'data-raw="'+k+'"':'data-sort="'+k+'"'}>${title} ${controls?'':direction(k)}${sub?`<small>${sub}</small>`:''}</button></th>`;
 };
 const head=`<thead><tr><th class="pinned">${controls?'':`<span class="place">#</span>`}${t('Model','模型')}</th>${cols.map(header).join('')}${controls?'':`<th>${label('weights')}</th>`}</tr></thead>`;
 const rowHtml=({n,rank})=>{
  const idx=names.indexOf(n);
  return `<tr><td class="pinned"><button data-run="${idx}" class="model-link"><span class="place ${rank===1?'top':''}">${rank}</span>${methodName(n)}</button></td>${cols.map(k=>{
    const v=raw(n,k);
    if(pulseKey(k)){
      const value=k==='fields_per_s'?v.toFixed(2):fmtValue(k,v);
      const bar=k==='agree'?`<span class="meter"><i style="width:${100*v/1024}%"></i></span>`:'';
      return `<td class="${k==='seconds'?'active':''}"><button class="num" data-raw="${k}" data-idx="${idx}" aria-label="${methodName(n)} · ${displayTitle(k)} · ${value}">${bar}${value}</button></td>`;
    }
    const win=!book[k]?.neutral&&sortedRows(k).find(r=>r.n===n).rank===1;
    const action=k==='quality'?'data-run="'+idx+'"':view==='quality'?'data-part="'+k+'"':'data-raw="'+k+'"';
    return `<td class="${k===sortKey?'active':''} ${win?'win':''}"><button class="num" ${action} data-idx="${idx}" aria-label="${methodName(n)} · ${displayTitle(k)} · ${fmtValue(k,v)}">${k==='quality'?`<span class="meter"><i style="width:${v}%"></i></span>`:''}${fmtValue(k,v)}</button></td>`;
  }).join('')}<td><button class="weight-button" data-files="${idx}" aria-label="${methodName(n)} · ${label('weights')}">${checkpoints(n).length?icon('download',17):icon('info',16)}</button></td></tr>`;
 };
 const selfRow=(r,i,baseline=false)=>`<tr class="self"><td class="pinned"><button class="model-link" ${baseline?'data-preview="'+r.results[0].gate+'" data-index="'+i+'"':'data-local-info="'+i+'"'}>${esc(r.model)}</button></td>${cols.map(k=>{
   const g=+k.at(-1),v=baseline?get(r,g):null;
   if(baseline?!v:r.values[k]==null)return `<td><button data-help="missing">—</button></td>`;
   return `<td><button class="num" ${baseline?'data-preview="'+g+'" data-index="'+i+'"':'data-raw="'+k+'" data-local="'+i+'"'}>${k==='fields_per_s'?r.values[k].toFixed(2):fmtValue(k,baseline?(passMode?v.passed:v.score):r.values[k])}</button></td>`;
 }).join('')}${controls?'':'<td>—</td>'}</tr>`;
 const selected=imported.filter(r=>cols.some(k=>k in r.values));
 const previous=$('score-table').querySelector('.scroll')?.scrollLeft||0;
 $('score-table').innerHTML=`${imported.length?`<div class="locals">${t('Local reports','本地报告')} ${imported.map((r,k)=>`<button data-remove="${k}" title="${t('Remove','移除')}">${esc(r.model)} ${icon('close',16)}</button>`).join('')}</div>`:''}
 <div class="scroll" tabindex="0"><table class="league ${overview?'overall':''} ${view==='speed'?'speed-table':''}">${head}<tbody>${controls?window.baselines.map((r,i)=>selfRow(r,i,true)).join(''):order.map(rowHtml).join('')}</tbody>
 ${selected.length?`<tbody><tr><th class="sep" colspan="${cols.length+2}">${t('Self-reported · local hardware · unranked','本地自测 · 硬件不同 · 不参与公开排名')}</th></tr>${selected.map(r=>selfRow(r,imported.indexOf(r))).join('')}</tbody>`:''}</table></div>`;
 const scroll=$('score-table').querySelector('.scroll');
 if(!overview&&!controls){
  const th=scroll.querySelector('th.active'),pinned=scroll.querySelector('.pinned');
  scroll.scrollLeft=previous;
  if(th&&(th.offsetLeft-previous<pinned.offsetWidth||th.offsetLeft-previous+th.offsetWidth>scroll.clientWidth))scroll.scrollLeft=th.offsetLeft-pinned.offsetWidth;
 }
 $('notes').innerHTML=`<div class="explain">${icon('info',18)}<p>${view==='speed'?dimText('cost'):overview?t('Select a column to rank models. Open any score to see its calculation. The other five dimensions contribute to physical performance.','点列头切换排名依据，点分数查看计算过程。这五个维度单独计入物理表现分。'):controls?t('Select a result to inspect individual conditions. A dash indicates an unmeasured check.','点击成绩查看逐条件误差。横线表示缺测。'):dimText(view)} <a href="#protocol">${label('protocol')}</a></p></div>
 <div class="bottom-link"><div><h2>${t('Run your own model','测试自己的模型')}</h2><p>${t('Use one Python adapter for all six dimensions. Results stay on your device.','一个 Python 适配器即可接入六个维度，结果保留在本机。')}</p></div><a href="#start" class="btn primary">${icon('terminal')}${label('start')}</a></div>`;
}
function exportRanking(){
 const rows=[['rank','model','physical_performance',...physical,...physical.map(d=>d+'_weight_pct')]];
 for(const {name,rank,total,scores} of qualityRanks)
   rows.push([rank,methodName(name),number(total),...physical.map(d=>number(scores[d])),...physical.map(d=>+qualityShare(d).toFixed(6))]);
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
 a.download='magbench-'+view+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 const d=b.dataset;
 if(d.pulseInfo!==undefined)pop(t('Timing and accuracy','计时与精度说明'),pulseProtocol(),'1 × H200');
 if(d.rules!==undefined)pop(t('Physical performance and pulse timing','物理表现与脉冲计时'),overviewInfo());
 if(d.guide)pop(dimTitle(d.guide),`<p>${dimText(d.guide)}</p><p>${rubric()}</p>${metricLinks(d.guide)}`);
 if(d.run!==undefined)showRun(names[d.run]);
 if(d.files!==undefined)showRun(names[d.files],true);
 if(d.sort){if(d.sort===sortKey){if(d.sort==='quality')pop(label('protocol'),overviewInfo());else if(dims.includes(d.sort))location.hash='rank-'+d.sort;else showMetric(d.sort)}else{sortKey=d.sort;table()}}
 if(d.togglePass!==undefined){passMode=!passMode;sortKey=(passMode?'passG':'G')+sortKey.at(-1);table()}
 if(d.part)showDimension(names[d.idx],d.part);
 if(d.raw)showMetric(d.raw,d.local===undefined?names[d.idx]:imported[d.local].model,imported[d.local]);
 if(d.localInfo!==undefined){
  const r=imported[d.localInfo];
  pop(esc(r.model),`<p>${t('Self-reported measurements. Select a metric to inspect it.','本地自测，选择指标查看详情。')}</p>${dims.map(k=>metricsOf(k).filter(x=>r.values[x.key]!=null).map(m=>`<button class="local-item" data-raw="${m.key}" data-local="${d.localInfo}">${m.title} · ${fmtValue(m.key,r.values[m.key])}</button>`).join('')).join('')}`);
 }
 if(d.export!==undefined)exportRanking();
});
function metricLinks(d){
 return `<div class="metric-links">${metricsOf(d).sort((a,b)=>Number(pulseKey(b.key))-Number(pulseKey(a.key))).filter(m=>!m.key.startsWith('passG')).map(m=>`<button class="local-item" data-raw="${m.key}">${m.title} ${direction(m.key)}</button>`).join('')}</div>`;
}
function dimensionTasks(){
 return lead(label('tasks'),t('Select a metric to see how it is measured and compare the results.','选择指标，查看测量方法和各模型的实测结果。'))+
 `<div class="dimension-block"><h2><a href="#rank-summary">${dimTitle('summary')} · 256 × 256 ↗</a></h2>
 <p>${t('One H200 delivers 10 ns endpoints. The angular error uses the scheduled endpoints of 100 test conditions.','在单张 H200 上测量交付 10 ns 终态的吞吐量，按 100 组测试条件各自的终态时刻计算角误差。')}</p>
 <button class="local-item" data-summary-rules>${t('Measurement details','测量方法')}</button></div>`+dims.map(d=>`<div class="dimension-block"><h2><a href="#rank-${d}">${dimTitle(d)} · ${shareLabel(d)} ↗</a></h2><p>${dimText(d)} ${d==='cost'?legacyNote():''}</p>${metricLinks(d)}</div>`).join('');
}
