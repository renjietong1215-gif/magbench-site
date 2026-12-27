'use strict';
// Recompute summaries and verify tolerances. No network requests and no model code.
const get = (r,g) => r.results.find(v=>v.gate===g);
function validReport(raw, reference, t=(en)=>en){
  const fail=()=>{throw Error(t('Invalid or incomplete MB9-v1 report.','文件不符合 MB9-v1 格式，或条件不完整。'))};
  if(!raw||raw.protocol!=='MB9-v1'||typeof raw.model!=='string'||!raw.model.trim()||[...raw.model].length>64||
     !Array.isArray(raw.results)||!Array.isArray(raw.cases)||!Array.isArray(raw.systems)||
     !raw.systems.length||new Set(raw.systems).size!==raw.systems.length||
     raw.systems.some(k=>!reference.systems.includes(k))||!['point','ensemble'].includes(raw.film_sampling))fail();
  const expected=reference.results.filter(q=>raw.systems.includes(q.system));
  if(raw.results.length!==expected.length||raw.cases.length!==expected.reduce((sum,q)=>sum+q.count,0))fail();
  const results=expected.map(q=>{
    const v=get(raw,q.gate), cases=raw.cases.filter(c=>c.gate===q.gate);
    const ids=new Set(reference.cases.filter(c=>c.gate===q.gate).map(c=>c.case));
    if(!v||q.system!==v.system||q.count!==v.count||cases.length!==q.count||!Number.isFinite(v.score))fail();
    let total=0, pass=0;
    for(const c of cases){
      const control=reference.cases.find(x=>x.gate===q.gate&&x.case===c.case);
      if(!ids.delete(c.case)||!Number.isFinite(c.score)||c.score<0||c.score>100||typeof c.failure!=='string'||
         !c.errors||!c.limits||Array.isArray(c.errors)||Array.isArray(c.limits))fail();
      const keys=Object.keys(c.errors);
      if (c.failure && q.gate<7)fail();
      if(!c.failure && (keys.length!==Object.keys(control.limits).length ||
        keys.some(k=>!Object.hasOwn(control.limits,k)||Math.abs(c.limits[k]-control.limits[k])>1e-8)))fail();
      if(keys.length!==Object.keys(c.limits).length||Boolean(keys.length)===Boolean(c.failure))fail();
      let ratio=c.failure?Infinity:0;
      for(const k of keys) {
        if(!Number.isFinite(c.errors[k])||c.errors[k]<0||!Number.isFinite(c.limits[k])||c.limits[k]<=0)fail();
        ratio=Math.max(ratio,c.errors[k]/c.limits[k]);
      }
      if(Math.abs(c.score-100/(1+ratio))>1e-7||c.passed!==(ratio<=1))fail();
      total+=c.score;pass+=+c.passed;
    }
    if(v.passed!==pass||Math.abs(total/q.count-v.score)>1e-7)fail();
    return {...q,score:v.score,passed:pass};
  });
  return {results,model:raw.model.trim(),systems:raw.systems,film_sampling:raw.film_sampling,cases:raw.cases};
}

if(typeof module!=='undefined')module.exports=validReport;
