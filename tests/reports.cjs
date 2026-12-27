// Run with node tests/reports.cjs. Works without any third-party packages.
const assert=require('node:assert/strict');
const validReport=require('../docs/validate.js');
const reference=require('../docs/reports/identity.json');
for (const sample of ['identity','rigid_wall','applied_field','uniform_film','thermal_llg']){
  const report=require('../docs/reports/'+sample+'.json');
  const valid=validReport(report,reference);
  assert.equal(valid.results.length,report.results.length);
  for(const change of [
    r=>r.cases.pop(),r=>r.cases.push(r.cases[0]),r=>r.results[0].score++,
    r=>r.cases[0].passed=!r.cases[0].passed,r=>r.cases[0].limits={},
    r=>r.protocol='unknown', r=>r.cases[0].case='unknown',
    r=>r.cases[0].score=NaN, r=>r.results[0].passed=-1,
    r=>r.cases[0].limits[Object.keys(r.cases[0].limits)[0]]*=2
  ]){
    const broken=structuredClone(report);
    change(broken);
    assert.throws(()=>validReport(broken,reference));
  }
}
console.log('Validated five local reports and rejected 50 inconsistent reports.');

// Exercise the two language variants of all condition and model explanations.
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const docs=path.join(__dirname,'..','docs');
const context=vm.createContext({window:{},assert});
for(const file of ['validate','reports','metrics','interpret','film-inputs','explain'])
  vm.runInContext(fs.readFileSync(path.join(docs,file+'.js'),'utf8'),context);
vm.runInContext(`
const esc=String, number=x=>x.toFixed(2), repo='.';
let zh=false;
const t=(a,b)=>zh?b:a;
for (zh of [false,true]) {
  let total=0, scores=0;
  for(const r of window.baselines){
    validReport(r,window.baselines[0]);
    for(const v of r.results){
      const cases=r.cases.filter(c=>c.gate===v.gate);
      const html=interpretModel(r,v.gate,cases)+conditionList(cases);
      assert(!/undefined|NaN/.test(html));
      assert.equal(html.split('<summary>').length-1,v.count);
      total+=cases.length;
      scores++;
    }
  }
  assert.equal(total,705);
  assert.equal(scores,27);
}`,context);
console.log('Checked 27 model-task explanations and 705 conditions in both languages.');
