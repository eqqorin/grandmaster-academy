// Missing or incomplete review phases are not zero-accuracy samples.
export function summarizeReviewSample195(items,rating=null){
  const rows=Array.isArray(items)?items.filter(r=>r&&typeof r==='object'):[];
  const avg=key=>{
    let n=0,total=0;
    for(const e of rows){
      const v=e[key];
      if(!Number.isSafeInteger(v?.n)||v.n<=0||!Number.isFinite(v.score)||v.score<0||v.score>100)continue;
      n+=v.n;total+=v.n*v.score;
    }
    return n?Math.round(total/n):null;
  };
  const blunders=rows.map(e=>e.blunders).filter(n=>Number.isSafeInteger(n)&&n>=0);
  return {games:rows.length,accuracy:avg('all'),opening:avg('opening'),endgame:avg('endgame'),
    blunders:blunders.length?+(blunders.reduce((a,b)=>a+b,0)/blunders.length).toFixed(1):null,
    rating:Number.isFinite(rating)?rating:null};
}
