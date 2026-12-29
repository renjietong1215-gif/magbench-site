'use strict';
const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const path=require('node:path'), base=path.join(__dirname,'..','docs');
const read=file=>fs.readFileSync(path.join(base,file),'utf8');
const physical=['physics','texture','symmetry','thermal','generalization'];
const el={'score-table':{},'notes':{},'board-top':{}};
let chinese=false,detail;
const context={window:{},document:{addEventListener(){}},$:k=>el[k],physical,
  t:(en,zh)=>chinese?zh:en, pop:(title,html)=>detail=title+html, label:k=>k, icon:()=>'', dimTitle:k=>k, boardHeader:()=>'',revealTab(){}};
vm.createContext(context);
for(const file of ['summary','film-results','film-board']) vm.runInContext(read(file+'.js'),context);
const scores=context.window.filmScores;
assert.equal(Object.keys(scores).length,8);
for(const [name,s] of Object.entries(scores)){
  assert.equal(s.by_temperature.length,3);
  assert.equal(s.generalization,Math.max(...s.by_temperature));
  for(const k of physical) assert(Number.isFinite(s[k])&&s[k]>=0);
  if(!['FLARE','MagneX','NeuralMAG'].includes(name))assert.equal(s.pred_sd_mz,0);
}
for(const d of physical){
  const rows=context.filmRanks(d);
  const csv=read('downloads/film-'+d+'.csv').trim().split('\n').slice(1);
  assert.equal(csv.length,8);
  rows.forEach((r,i)=>{
    assert.equal(r.rank,1+rows.filter(q=>q[d]<r[d]).length);
    const fields=csv[i].split(',');
    assert.equal(fields[0],r.name);
    assert.equal(Number(fields[5]),r[d]);
  });
  for(chinese of [true,false]){
    context.view=d;context.filmTable();
    const html=el['score-table'].innerHTML;
    assert.equal((html.match(/data-method=/g)||[]).length,8);
    for(const r of rows){
      context.filmDetail(d,r.name);
      assert(detail.includes(r.name));
      assert(!/undefined|NaN/.test(detail+html));
    }
  }
}
console.log('Verified all five film rankings, CSVs and bilingual dialogs.');
const stochastic=new Set(['FLARE','MagneX','NeuralMAG']);
const fields=['mean_m_vector_error','spin_correlation_rmse','half_turn_rms','mean_mz_w1','worst_temperature_deg'];
for(const d of ['all',...physical]){
  const file=read('downloads/film-'+d+'.csv').trim().split('\n');
  const cols=file.shift().split(',');
  const dims=d==='all'?physical:[d], seen=new Set();
  const header=['method','grid','conditions','references_per_condition','predictions_per_condition',
    ...dims.map(k=>fields[physical.indexOf(k)])];
  if(dims.includes('thermal'))header.push('pred_sd_mz','ref_sd_mz');
  if(dims.includes('generalization'))header.push('angle_30K_deg','angle_150K_deg','angle_300K_deg');
  assert.deepEqual(cols,header);
  for(const row of file){
    const [name,grid,conditions,refs,draws,...rest]=row.split(',');
    assert(!seen.has(name));seen.add(name);
    assert.deepEqual([grid,conditions,refs,draws],['256x256','12','5',stochastic.has(name)?'5':'1']);
    const values=dims.map(k=>scores[name][k]);
    if(dims.includes('thermal'))values.push(scores[name].pred_sd_mz,scores[name].ref_sd_mz);
    if(dims.includes('generalization'))values.push(...scores[name].by_temperature);
    assert.deepEqual(rest.map(Number),values);
  }
  assert.deepEqual(seen,new Set(Object.keys(scores)));
}
console.log('Verified all six aggregate files including thermal spread and temperature breakdowns.');
