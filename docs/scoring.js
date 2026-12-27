'use strict';
// The reference set is fixed. Local reports never change its ranks or denominators.
(function () {
  const cohort = window.measuredRuns;
  const names = Object.keys(cohort);
  const mean = xs => xs.reduce((a,b)=>a+b,0)/xs.length;
  const changes = ['drive','Ms','damping','width','thickness','wall','joint'];
  const timings = suffix => ['500','5000'].map(h=>h+'ps_'+suffix);
  // Each inner group gets one equal share. Within a group, each observable has equal weight.
  const groups = {
    physics: [Array.from({length:9},(_,i)=>'G'+(i+1))],
    texture: [['mean_error']],
    symmetry: [['mirror'],['both']],
    thermal: [['energy_x1000'],['Iz_x1000'],[1,4,8,1024].map(k=>'K'+k+'_pp')],
    generalization: [changes.map(k=>k+'_E'), changes.map(k=>k+'_R')],
    cost: [timings('L1_ms'),timings('Q48_fields_per_s'),[...timings('R1_MiB'),...timings('R48_MiB')]]
  };
  const high = k=>/^G\d$|^passG|_R$|Q48_|^(both|dual_accuracy|mean_accuracy|coverage|resolved)$/.test(k);
  const digits = k=>/^G\d$|_R$|_ms$|_s$|_pp$/.test(k)?2:
    /^(both|one|neither|resolved|unresolved|passG)|MiB$/.test(k)?0:5;
  const rounded = (v,k)=>+v.toFixed(digits(k));
  function points(row,k) {
    const v=rounded(row[k],k);
    let ahead=0, tied=0;
    for(const n of names){
      const diff=(rounded(cohort[n][k],k)-v)*(high(k)?1:-1);
      if(diff>0) ahead++;
      else if(diff===0) tied++;
    }
    return 100*(1-(ahead+(tied-1)/2)/(names.length-1));
  }
  window.computeScores = config => {
    const dims=Object.keys(groups);
    if(dims.some(d=>!Number.isFinite(config[d])||config[d]<0)||Math.abs(dims.reduce((s,d)=>s+config[d],0)-100)>1e-6)
      throw new Error('Expected nonnegative weights adding up to 100.');
    const rows=names.map(name=>{
      const scores={};
      for(const d of dims)scores[d]=mean(groups[d].map(g=>mean(g.map(k=>points(cohort[name],k)))));
      return {name,scores,total:dims.reduce((s,d)=>s+config[d]*scores[d]/100,0)};
    }).sort((a,b)=>+b.total.toFixed(2)-a.total.toFixed(2));
    rows.forEach((r,i)=>r.rank=i&&r.total.toFixed(2)===rows[i-1].total.toFixed(2)?rows[i-1].rank:i+1);
    return rows;
  };
  window.scoreRules={groups,high,digits,rounded,points};
})();

// Public comparisons keep compute time separate from physical performance.
window.publicRanks = function (config, mode) {
  if(!['quality','speed'].includes(mode))throw new Error('Unknown leaderboard');
  const dims=Object.keys(window.scoreRules.groups).filter(k=>k!=='cost');
  const weight=dims.reduce((s,k)=>s+config[k],0);
  if(mode==='speed'){
    const rows=Object.keys(window.measuredRuns).map(name=>{
      const scores=window.speedRuns[name];
      if(!Number.isFinite(scores?.seconds)||scores.seconds<=0)throw new Error('Missing pulse timing');
      return {name,scores,total:scores.seconds};
    }).sort((a,b)=>a.total-b.total);
    rows.forEach((r,i)=>r.rank=i&&r.total===rows[i-1].total?rows[i-1].rank:i+1);
    return rows;
  }
  if(mode==='quality'&&!(weight>0))throw new Error('Set at least one physics weight.');
  const rows=Object.keys(window.measuredRuns).map(name=>{
    const row=window.measuredRuns[name], scores={};
    const mean=xs=>xs.reduce((s,v)=>s+v,0)/xs.length;
    for(const d of dims)scores[d]=mean(window.scoreRules.groups[d].map(g=>mean(g.map(k=>window.scoreRules.points(row,k)))));
    return {name,scores,total:dims.reduce((s,k)=>s+scores[k]*config[k],0)/weight};
  }).sort((a,b)=>+b.total.toFixed(2)-a.total.toFixed(2));
  rows.forEach((r,i)=>r.rank=i&&r.total.toFixed(2)===rows[i-1].total.toFixed(2)?rows[i-1].rank:i+1);
  return rows;
};
