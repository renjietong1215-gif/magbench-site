'use strict';
const assert = require('node:assert/strict');
global.window=global;
for(const file of ['config','results','scoring','checkpoints','methods'])require('../docs/'+file+'.js');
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
const latency = '5000ps_L1_ms', throughput = '5000ps_Q48_fields_per_s';
for(const r of speed){
  const key = measuredRuns[r.name];
  const faster = labels.filter(n=>measuredRuns[n][latency]<key[latency]).length;
  const higher = labels.filter(n=>measuredRuns[n][throughput]>key[throughput]).length;
  assert(Math.abs(r.total-100*(1-(faster+higher)/14))<1e-8);
}
assert.equal(speed.filter(r=>r.rank===1).length,2);
for(const r of speed)assert.equal(r.rank,1+speed.filter(t=>+t.total.toFixed(2)>+r.total.toFixed(2)).length);
for(const r of quality) {
  const physical = keys.filter(k=>k!=='cost');
  const target = physical.reduce((s,k)=>s+r.scores[k]*scoreConfig[k],0)/(100-scoreConfig.cost);
  assert(Math.abs(r.total-target)<1e-7);
}
const before=JSON.stringify({speed,quality});
for(const n of labels){
  for(const k of scoreRules.groups.cost.flat()){
    if(k!==latency&&k!==throughput)measuredRuns[n][k]=0;
  }
}
assert.equal(JSON.stringify({speed:publicRanks(scoreConfig,'speed'),quality:publicRanks(scoreConfig,'quality')}),before);
console.log('Verified the independent 5 ns and physical leaderboards.');
