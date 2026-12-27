'use strict';
const assert = require('node:assert/strict');
global.window=global;
for(const file of ['config','results','speed','scoring','checkpoints','methods'])require('../docs/'+file+'.js');
const labels=Object.keys(measuredRuns), keys=Object.keys(scoreRules.groups);
assert.equal(labels.length,8);
assert.equal(keys.length,6);
assert.deepEqual(weights,require('../docs/downloads/weights.json'));
assert.equal(weights.length,18);
for(const w of weights) {
  assert(labels.includes(w.model));
  assert.match(w.sha256,/^[0-9a-f]{64}$/);
  assert(w.bytes>0);
}
for(const n of labels){
  const r=measuredRuns[n];
  assert.match(methodInfo[n].paper,/^https:\/\//);
  assert.equal(r.cases.length,235);
  for(let g=1;g<=9;g++){
    const group=r.cases.filter(c=>g===c.gate);
    assert.equal(group.length,[48,48,48,6,1,6,24,30,24][g-1]);
    assert.equal(+(group.reduce((s,v)=>s+v.score,0)/group.length).toFixed(2),r['G'+g]);
    assert.equal(group.filter(c=>c.passed).length,r['passG'+g]);
    for(const c of group){
      const ratio=c.failure?Infinity:Math.max(...Object.keys(c.errors).map(k=>c.errors[k]/c.limits[k]));
      assert(Math.abs(c.score-100/(1+ratio))<1e-7);
      assert.equal(c.passed,ratio<=1);
    }
  }
  assert.equal(r.both+r.one+r.neither+r.unresolved,304);
  assert(Math.abs(r.mean_error-r.zero_response-r.excess)<1e-10);
}
const leaderboard=computeScores(scoreConfig);
for(const [i,r] of leaderboard.entries()){
  assert(r.total>=0&&r.total<=100);
  if(i)assert(+r.total.toFixed(2)<=+leaderboard[i-1].total.toFixed(2));
  const explicit=keys.reduce((s,k)=>s+r.scores[k]*scoreConfig[k]/100,0);
  assert(Math.abs(explicit-r.total)<1e-10);
}
for(const k of keys){
  const config=Object.fromEntries(keys.map(x=>[x,x===k?100:0]));
  const rows=computeScores(config);
  assert(Math.abs(rows.reduce((s,r)=>s+r.total,0)-400)<1e-8);
  for(const r of rows)assert(Math.abs(r.total-r.scores[k])<1e-8);
}
assert.equal(scoreRules.points(measuredRuns.NeuralMAG,'G4'),scoreRules.points(measuredRuns.MagneX,'G4'));
assert.throws(()=>computeScores({...scoreConfig,physics:-1}));
console.log('Checked 1,880 cases, 18 weights, six dimensions, tied ranks and weighted totals.');

const speed = publicRanks(scoreConfig,'speed'), quality = publicRanks(scoreConfig,'quality');
assert.deepEqual(Object.keys(speedRuns).sort(),[...labels].sort());
assert.equal(speed.length,labels.length);
const csv = require('node:fs').readFileSync(require('node:path').join(__dirname,'../docs/downloads/speed.csv'),'utf8').trim().split(/\r?\n/);
assert.equal(csv.length,9);
for(const [i,r] of speed.entries()){
  const data = speedRuns[r.name];
  assert.equal(data.trials.length,3);
  assert(data.trials.every(x=>Number.isFinite(x)&&x>0));
  assert.equal(data.seconds,[...data.trials].sort((a,b)=>a-b)[1]);
  assert.equal(r.total,data.seconds);
  assert.equal(r.rank,1+speed.filter(v=>v.total<r.total).length);
  if(i)assert(r.total>=speed[i-1].total);
  assert(Math.abs(data.seconds*data.fields_per_s-1024)<1e-8);
  assert.equal(1024%data.batch,0);
  assert(data.streams>0&&data.streams*data.batch<=1024);
  assert(data.reserved_MiB>0&&data.eager_rms<=1e-5&&data.eager_max_abs<=1e-4);
  assert(data.error>=0&&data.error<=2.000002);
  assert(Number.isInteger(data.agree)&&data.agree>=0&&data.agree<=1024);
  assert(Math.abs(data.mean_mx)<1.00001);
  const row=csv[i+1].split(',');
  assert.equal(+row[0],r.rank);
  assert.equal(row[1],r.name);
  assert.equal(+row[2],r.total);
  if(data.operator){
    const op=data.operator;
    assert(op.base>0&&op.optimized>0&&op.exact);
    for(const [times,v] of [[op.control_trials,op.base],[op.candidate_trials,op.optimized]]){
      assert.equal(times.length,3);
      assert.equal([...times].sort((a,b)=>a-b)[1],v);
    }
  }
}
assert.deepEqual(publicRanks({},'speed'),speed);
for(const r of quality) {
  const physical = keys.filter(k=>k!=='cost');
  const target = physical.reduce((s,k)=>s+r.scores[k]*scoreConfig[k],0)/(100-scoreConfig.cost);
  assert(Math.abs(r.total-target)<1e-7);
}
const before=JSON.stringify({speed,quality});
for(const n of labels){
  for(const k of scoreRules.groups.cost.flat()){
    measuredRuns[n][k]=0;
  }
}
assert.equal(JSON.stringify({speed:publicRanks(scoreConfig,'speed'),quality:publicRanks(scoreConfig,'quality')}),before);
console.log('Verified the independent 1,024 × 10 ns and physical leaderboards.');
