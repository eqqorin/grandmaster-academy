// Practice-only variety. Keep difficulty close to the original ramp and
// avoid recent positions whenever the eligible band has fresh candidates.
// Ranked runs never call this selector: their puzzles and scores are server-owned.
export function choosePractice187(pool,{phase='mixed',score=0,used=new Set(),recent=[],random=Math.random}={}){
  const target=400+Math.max(0,Number(score)||0)*75;
  const candidates=pool.filter(p=>!used.has(p[6])&&(phase==='mixed'||p[5]===phase));
  if(!candidates.length)return null;
  const distance=p=>Math.abs(p[3]-target);
  candidates.sort((a,b)=>distance(a)-distance(b));
  const limit=Math.max(125,distance(candidates[0])+75);
  const near=candidates.filter(p=>distance(p)<=limit).slice(0,24);
  // Sparse phases may have fewer than eight comparable positions. Keep them
  // playable rather than jumping to a dramatically higher difficulty.
  const seen=new Set(recent),fresh=near.filter(p=>!seen.has(p[6]));
  const eligible=fresh.length?fresh:near;
  return eligible[Math.min(eligible.length-1,Math.max(0,Math.floor(random()*eligible.length)))];
}
export function rememberPractice187(recent,key){
  return [...recent.filter(p=>p!==key),key].slice(-100);
}
