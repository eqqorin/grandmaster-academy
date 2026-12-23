// Inputs are the deduplicated, newest-first review history and this profile's cards.
export function compareTen(games){
  const sample=rows=>{
    const moves=rows.reduce((n,g)=>n+g.all.n,0);
    const errors=rows.reduce((n,g)=>n+g.blunders,0);
    return {games:rows.length,moves,errors,rate:moves?100*errors/moves:null};
  };
  return [sample(games.slice(0,10)),sample(games.slice(10,20))];
}

export function recurring(cards,day){
  const groups=new Map();
  for(const c of cards){
    if(!c.source||!c.theme||!c.fen||!c.bestU)continue;
    const row=groups.get(c.theme)??{theme:c.theme,games:new Set(),positions:new Map()};
    groups.set(c.theme,row);
    row.games.add(c.source);
    if(!c.solved||(Number.isInteger(c.dueDay)&&c.dueDay<=day&&c.repetitions!==4)){
      const key=c.fen.split(" ").slice(0,4).join(" ");
      if(!row.positions.has(key))row.positions.set(key,c);
    }
  }
  const winner=[...groups.values()].filter(g=>g.games.size>=2&&g.positions.size)
    .sort((a,b)=>b.games.size-a.games.size||b.positions.size-a.positions.size)[0];
  return winner&&{theme:winner.theme,count:winner.games.size,cards:[...winner.positions.values()].slice(0,5)};
}

export function splits(games,clock="",side="",prefix=[]){
  const groups=new Map();
  for(const g of games){
    if((clock&&clock!==g.clock)||(side&&side!==g.side)||!["W","D","L"].includes(g.outcome))continue;
    if(!prefix.every((m,i)=>g.moves[i]===m))continue;
    const move=g.moves[prefix.length];
    if(!move)continue;
    const row=groups.get(move)??{move,W:0,D:0,L:0};
    row[g.outcome]++;
    groups.set(move,row);
  }
  return [...groups.values()].map(r=>({...r,n:r.W+r.D+r.L,win:Math.round(100*r.W/(r.W+r.D+r.L))}))
    .sort((a,b)=>b.n-a.n||a.move.localeCompare(b.move));
}

export function ghostScore(times,ms){
  let lo=0,hi=times.length;
  while(lo<hi){
    const mid=(lo+hi)>>1;
    if(times[mid]<=ms)lo=mid+1;
    else hi=mid;
  }
  return lo;
}
export function readGhost(value){
  try{
    const a=JSON.parse(value);
    if(Array.isArray(a)&&a.length<=10000&&a.every((t,i)=>Number.isSafeInteger(t)&&t>=0&&(!i||a[i-1]<=t)))return a;
  }catch{}
  return [];
}
