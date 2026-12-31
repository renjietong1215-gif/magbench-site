'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname,'..','docs');
const read = file => fs.readFileSync(path.join(root,file),'utf8');
const el = {'score-table':{},notes:{}};
let chinese = false, modal;
const context = {
  window:{}, document:{addEventListener(){}}, $:id=>el[id], icon:()=>'',
  methodPaper:key=>context.window.methodInfo[key].paper, label:key=>key,
  t:(en,zh)=>chinese?zh:en, pop:(title,html)=>{modal={title,html};}
};
vm.createContext(context);
for(const script of ['methods','summary']) vm.runInContext(read(script+'.js'), context);
const speed=context.summaryRanks('throughput'), errors=context.summaryRanks('angle');
const models=['AD','CNO','DPOT','FLARE','FNO','MagneX','NeuralMAG','U-Net'];
for(const rows of [speed,errors]){
  assert.deepEqual(Array.from(rows,r=>r.name).sort(),models);
  for(const r of rows){
    assert.equal(r.grid,256);
    assert(r.name==='FLARE' ? r.fp===16 : [32,64].includes(r.fp));
    assert(Number.isInteger(r.complete) && r.complete>=0);
    assert(Number.isInteger(r.tail) && r.tail>0);
    assert(r.share>=0 && r.share<=1);
    assert.equal(r.throughput,r.complete+r.share*r.tail);
    if(r.interval){
      assert.equal(r.complete,0);
      assert(Math.abs(r.throughput-(r.interval[0]+r.interval[1])/2)<1e-12);
    }
    if(r.angle!=null){
      assert(Math.abs(r.angle-r.degrees/1.8)<1e-12);
      assert(r.angle>=0 && r.angle<=100);
    }
  }
}
for(const r of speed) assert.equal(r.rank,1+speed.filter(v=>v.throughput>r.throughput).length);
for(const r of errors) assert.equal(r.rank,1+errors.filter(v=>v.angle<r.angle).length);
for(let i=1;i<models.length;i++){
  assert(speed[i-1].throughput>=speed[i].throughput);
  assert(errors[i-1].angle<=errors[i].angle);
}
for(const [name,throughput,error] of [['AD','576.84','19.98'],['FNO','7188.96','25.06'],['U-Net','2221.34','20.76']]){
  const r=speed.find(r=>r.name===name);
  assert.equal(r.throughput.toFixed(2),throughput);
  assert.equal(r.angle.toFixed(2),error);
}
for(const name of ['DPOT','CNO','FNO','U-Net']){
  const r=speed.find(r=>r.name===name);
  assert(r.degrees>0 && r.draws===1);
  assert(r.complete>0 && r.fp===64);
}
for(chinese of [false,true]){
  for(context.sortKey of ['throughput','angle']){
    context.summaryTable();
    assert.equal(el.notes.innerHTML,'');
    const table=el['score-table'].innerHTML;
    assert.equal((table.match(/class="model-link"/g)||[]).length,8);
    assert.equal((table.match(/class="position best"/g)||[]).length,1);
    assert.match(table,chinese?/测试集角误差/:/Test-set angular error/);
    assert.match(table,chinese?/已测条件均值/:/Mean over tested cases/);
    assert.doesNotMatch(table,/单组|1 case|Ranked on 100 cases|100 组参与排名/);
    assert.equal((table.match(/<small>[0-9.]+°<\/small>/g)||[]).length,8);
    assert.match(table,chinese?/60 秒吞吐量/:/60 s throughput/);
    assert.doesNotMatch(table,/Schaffer|CNO-FM|DPOT-Ti|P2|1,024|新旧|旧版|新版/i);
    assert.match(context.summaryRules(),/3\.7–4\.5 ns/);
    for(const r of speed){
      context.showSummaryRow(r);
      assert.equal(modal.title,r.name);
      assert(!modal.html.includes('1/100'));
      assert(modal.html.includes(chinese?`共测 ${r.conditions} 组条件`:`We evaluated ${r.conditions} test condition`));
      if(['FNO','U-Net'].includes(r.name)){
        assert.doesNotMatch(modal.html,/10 ns 分成连续|ten consecutive 1 ns windows|11 次|11 network calls/);
        assert.match(modal.html,r.name==='FNO'?/38,812.22/:/12,150.75/);
      }
      if (['NeuralMAG','MagneX'].includes(r.name)) {
        assert.equal(r.conditions,12);
        assert(modal.html.includes('180°') && modal.html.includes('local-film.csv'));
        assert(modal.html.includes('physical-nine.csv'));
        const local=fs.readFileSync(path.join(__dirname,'../docs/downloads/local-film.csv'),'utf8').trim().split('\n');
        const fields=local[0].split(','), rec=local.find(s=>s.startsWith(r.name+',')).split(',');
        const count=Number(rec[fields.indexOf('predictions_per_condition')]);
        assert(modal.html.includes(count+' thermal paths') || modal.html.includes(count+' 条热轨迹'));
        for (const name of ['pulse_angle_deg','relax_angle_deg']) {
          assert(modal.html.includes(Number(rec[fields.indexOf(name)]).toFixed(2)+'°'));
        }
        assert.equal(r.throughput.toFixed(5),r.name==='NeuralMAG'?'0.21248':'0.24832');
        assert.equal(r.draws,1);
        assert.equal(r.degrees.toFixed(2),r.name==='NeuralMAG'?'54.04':'74.61');
        assert.equal(errors.find(v=>v.name===r.name).rank,r.name==='NeuralMAG'?7:8);
        assert.doesNotMatch(modal.html,/不参与角误差排名|excluded from the angular error ranking/);
      } else assert.equal(r.conditions,100);
      if(r.name==='AD'){
        assert.match(modal.html,/14 × 14/);
        assert.match(modal.html,chinese?/最外圈/:/outer ring/);
        assert.match(modal.html,/Tsit5/);
        assert.match(modal.html,/29\.49°/);
        assert.match(modal.html,/32\.54°/);
        assert.match(modal.html,/300 .*MuMax3/);
        assert.match(modal.html,/downloads\/ad-local\.csv/);
      } else assert(!modal.html.includes('ad-local.csv'));
      if(r.name==='FLARE'){
        assert.equal(r.throughput.toFixed(2),'1442.06');
        assert.equal(r.degrees.toFixed(4),'32.7907');
        assert.equal(r.batch,64);
        assert.match(modal.html,/Ralston/);
        assert.match(modal.html,/FP16 \/ FP32/);
        assert.equal(r.draws,5);
        assert.equal(r.angle.toFixed(2),'18.22');
      }
      assert(modal.html.includes(context.window.methodInfo[r.key].paper));
      assert(modal.html.includes(r.throughput.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})));
      if(r.angle!=null)assert(modal.html.includes(r.angle.toFixed(2)+'%'));
      else assert(!('degrees' in r));
      assert.doesNotMatch(modal.html,/undefined|NaN|Infinity/);
    }
  }
}
const csv = [['method','grid','precision','batch','completed_60s','last_batch','progress_fraction',
  'progress_basis','trajectories_per_60s','throughput_rank','test_conditions','predictions_per_condition',
  'references_per_condition','mean_angle_deg','mean_angle_pct','error_rank','inference_protocol','network_calls_10ns']];
for(const r of speed){
  csv.push([r.name,'256x256',r.fp===16?'FP16/FP32':'FP'+r.fp,r.batch,r.complete,r.tail,r.share,
    r.interval?'step_interval_midpoint':'wall_time',r.throughput.toFixed(8),r.rank,
    r.conditions,r.draws,5,r.degrees?.toFixed(8),r.angle?.toFixed(8),
    errors.find(v=>r.name===v.name).rank,
    ({'FNO':'chained_1ns','U-Net':'chained_1ns','FLARE':'ralston_7_per_phase','AD':'adaptive_tsit5','NeuralMAG':'rk4_c2','MagneX':'rk4_c2'})[r.name],
    ({'FNO':11,'U-Net':11,'FLARE':28,'NeuralMAG':800000,'MagneX':800000})[r.name]]);
}
const local=read('downloads/ad-local.csv').trim().split('\n').slice(1).map(line=>line.split(','));
assert.equal(local.length,2);
for(const [i,r] of local.entries()){
  assert.deepEqual(r.slice(0,7),['AD','local_drive','256x256','12','4','1','300']);
  assert.equal(r[7],['pulse_end','after_3.5_ns_relaxation'][i]);
  assert.equal(Number(r[8]).toFixed(2),['29.49','32.54'][i]);
  assert(Math.abs(Number(r[8])/1.8-Number(r[9]))<1.e-8);
}
const expected=csv.map(row=>row.join(',')).join('\n')+'\n';
const file='downloads/summary.csv';
if(process.argv.includes('--write-csv'))fs.writeFileSync(path.join(root,file),expected);
assert.equal(read(file).replaceAll('\r\n','\n'),expected);
console.log('Verified eight full-grid methods, time and solver fractions, angle ranks, bilingual details and summary CSV.');

// Exercise the same method dialogs reached from the dimension tables and weights page.
const details = vm.createContext({location:{protocol:'file:'},window:{},document:{addEventListener(){}},assert,
  dialog:{open:true,innerHTML:''}});
for(const script of ['reports','results','checkpoints','methods','scoring','dimensions','summary','board'])
  vm.runInContext(read(script+'.js'),details);
vm.runInContext(read('app.js').split('function chrome()')[0],details);
vm.runInContext(`
for (zh of [true,false]) {
  for (const n of names) {
    for(const fromFiles of [true,false]){
      showRun(n,fromFiles);
      const body=dialog.innerHTML;
      assert.doesNotMatch(body,/物理表现分|得分 × 权重|贡献|Physical score|Points × weight|Contribution|NaN|undefined/i);
      assert.equal((body.match(/data-part=/g)||[]).length,5);
      assert.equal((body.match(/class="file-link"/g)||[]).length,checkpoints(n).length);
    }
    for (const d of physical) {
      showDimension(n,d);
      assert.doesNotMatch(dialog.innerHTML,/物理表现分|贡献|Physical score|Contribution|NaN|undefined/i);
      assert(dialog.innerHTML.includes('data-raw='));
    }
  }
}
`,details);
console.log('Verified model dialogs, raw measurements and reference downloads in both languages.');

// Paper downloads contain method-level aggregates, with independent scopes.
function aggregates(file, n) {
  assert(read('app.js').includes('downloads/'+file+'.csv'));
  const [head,...rows]=read('downloads/'+file+'.csv').trim().split(/\r?\n/).map(s=>s.split(','));
  assert.equal(rows.length,n);
  assert(!/seed|input_id|case_id|sha256|path|checkpoint|condition_number/.test(head.join(',')));
  return rows.map(row=>{
    assert.equal(row.length,head.length);
    return Object.fromEntries(head.map((k,i)=>[k,row[i]]));
  });
}
const localFilm=aggregates('local-film',8);
const curves=aggregates('local-distribution',29);
const display=aggregates('local-fig3d',72);
const grid=[...new Set(curves.map(r=>+r.budget).filter(k=>k<=256))].sort((a,b)=>a-b);
assert.equal(grid.at(-1),256);
assert.deepEqual(new Set(display.map(r=>r.method)),new Set(localFilm.map(r=>r.method)));
for (const film of localFilm) {
  const n=+film.predictions_per_condition;
  const fixed=['AD','CNO-FM','DPOT-Ti','FNO','U-Net'].includes(film.method);
  const points=display.filter(r=>r.method===film.method);
  assert.equal(n===1,fixed);
  assert.deepEqual(points.map(r=>+r.budget),grid.filter(k=>fixed||k<=n));
  for(const r of points) {
    assert.equal(+r.measured_pool,n);
    assert.equal(+r.unique_draws,fixed?1:+r.budget);
    assert.equal(r.kind,fixed?'fixed_point':'subset_without_replacement');
    const full=curves.find(q=>q.method===film.method&&+q.budget===+r.unique_draws);
    assert(Math.abs(+r.RMSE_pp-Number(full.RMSE_fixed_reference_pp))<1e-10);
  }
}
for (const film of localFilm) {
  const pool=Number(film.predictions_per_condition);
  const points=curves.filter(r=>r.method===film.method);
  assert.equal(Number(points[0].budget),1);
  assert.equal(Number(points.at(-1).budget),pool);
  assert(Math.abs(Number(points.at(-1).RMSE_fixed_reference_pp)-Number(film.RMSE_pp))<1e-10);
  assert.equal(Number(points.at(-1).RMS_subset_vs_full_pp),0);
  for(const [i,row] of points.entries()) {
    assert.equal(+row.events,80);
    assert.equal(+row.conditions,12);
    assert.equal(+row.draws_per_condition,pool);
    assert(+row.lo95_pp <= +row.RMSE_fixed_reference_pp && +row.RMSE_fixed_reference_pp <= +row.hi95_pp);
    if(i) {
      assert(+row.budget > +points[i-1].budget);
      assert(+row.RMSE_fixed_reference_pp <= +points[i-1].RMSE_fixed_reference_pp+1e-10);
    }
  }
}
const gates=aggregates('physical-nine',81);
const rotation=aggregates('pulse-rotation',8);
const budget=aggregates('local-budget',8);
assert.equal(new Set(gates.map(r=>r.method)).size,9);
assert.equal(new Set(localFilm.map(r=>r.method)).size,8);
assert.equal(gates.filter(r=>r.field_averaging==='C2').length,18);
for (const r of gates) {
  assert.equal(+r.n,[48,48,48,6,1,6,24,30,24][+r.gate-1]);
  assert(+r.passing>=0 && +r.passing<=+r.n);
  assert(+r.mean>=0 && +r.mean<=100);
}
for (const r of localFilm) {
  assert.equal(+r.references_per_condition,300);
  assert.equal(+r.conditions,12);
  assert.equal(+r.local_both_correct_n + +r.local_one_correct_n + +r.local_neither_correct_n,12);
  assert(Math.abs(+r.fair_ES-r.reference_self-r.excess)<1e-10);
  assert.equal(r.field_averaging,['NeuralMAG','MagneX'].includes(r.method)?'C2':'none');
  const p=rotation.find(a=>a.model===r.method);
  assert.equal(+p.pairs,12);
  assert(+p.lo95<=+p.mean_rms && +p.mean_rms<=+p.hi95);
}
for(const b of budget) assert(Math.abs(+b.MuMax3_RMSE_pp-b.FLARE_RMSE_pp-b.advantage_pp)<1e-10);
console.log('Verified six paper downloads, plotted budgets and independent sample counts.');
