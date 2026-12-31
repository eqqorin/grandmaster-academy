// Independent exhaustive three-ply solver for KPP against KN, KB or KR.
// Squares are a1=0 through h8=63. Square 64 is an absent piece.
// Each record has eight bytes, as in queen.rs. No search scores enter this proof.
function solveShard(kind, layout, emit) {
  if (![1,2,3].includes(kind) || ![0,1,2].includes(layout)) throw Error('Invalid group');
  const absent=64;
  const near=new Uint8Array(4096);
  const pawn=new Uint8Array(65*64);
  const unit=new Uint8Array(65*64);
  const queen=new Uint8Array(4096);
  const between=new Uint8Array(4096*65);
  const kings=Array.from({length:64},()=>[]);
  const units=Array.from({length:64},()=>[]);
  for(let a=0;a<64;a++) for(let b=0;b<64;b++){
    if(a===b) continue;
    const x=(b&7)-(a&7), y=(b>>3)-(a>>3);
    const dx=Math.abs(x), dy=Math.abs(y), id=a*64+b;
    if(Math.max(dx,dy)===1) { near[id]=1; kings[a].push(b); }
    if(dx===1 && y===1) pawn[id]=1;
    if(kind===1 ? dx*dy===2 : kind===2 ? dx===dy : !dx || !dy){
      unit[id]=1;
      units[a].push(b);
    }
    if(dx===dy || !dx || !dy){
      queen[id]=1;
      const inc=Math.sign(x)+8*Math.sign(y);
      for(let at=a+inc;at!==b;at+=inc) between[id*65+at]=1;
    }
  }
  function clear(a,b,x,y,z) {
    const off=(a*64+b)*65;
    return !(between[off+x] || between[off+y] || between[off+z]);
  }
  function attacks(u,w,b,p,t) {
    return unit[u*64+w] && clear(u,w,b,p,t);
  }
  function holds(w,b,u,q,t) {
    // The remaining pawn is at most on rank six. It cannot guard rank eight.
    if(near[b*64+q] && !near[w*64+q]) return false;
    if(unit[u*64+q] && clear(u,q,b,w,t)) return false;
    // Mate counts. If the king is not in check exclude stalemate.
    if(queen[q*64+b] && clear(q,b,u,t,w)) return true;
    for(const to of kings[b]) {
      if(to===u || to===q || near[w*64+to] || pawn[t*64+to]) continue;
      if(!queen[q*64+to] || !clear(q,to,w,t,u)) return true;
    }
    if(u!==absent) for(const to of units[u]) {
      if(to===b || to===w || !clear(u,to,w,b,t)) continue;
      if(!queen[q*64+b] || !clear(q,b,w,to,t)) return true;
    }
    return false;
  }
  function promotes(w,b,u,p,t) {
    if(p===absent) return false;
    // Capturing the only black unit eliminates all attacks except the king.
    if(u!==absent && pawn[p*64+u] && holds(w,b,absent,u,t)) return true;
    const q=p+8;
    return q!==u && q!==b && q!==w && !attacks(u,w,b,q,t) && holds(w,b,u,q,t);
  }
  function force(w,b,u,p,t) {
    let n=0;
    for(const to of kings[b]){
      if(to===u || near[w*64+to] || pawn[p*64+to] || pawn[t*64+to]) continue;
      if(to===p || !promotes(w,to,u,p,to===t ? absent:t)) return 0;
      n++;
    }
    // Only king and pawn attacks constrain the defending unit. If the push
    // gives check a non-king defense must capture the checking pawn.
    if(u!==absent) for(const to of units[u]){
      if(to===b || to===w || !clear(u,to,b,p,t) || !clear(u,to,w,p,t)) continue;
      if(pawn[p*64+b] && to!==p) continue;
      if(to===p || !promotes(w,b,to,p,to===t ? absent:t)) return 0;
      n++;
    }
    return n;
  }
  function advance(w,b,u,p,t) {
    if(p<40) return 0;
    // A successful capturing key disqualifies the entire diagram, even when
    // the forward move also works. Any key must reach rank seven now.
    if(pawn[p*64+u] && force(w,b,absent,u,t)) return -1;
    const end=p+8;
    if(end===w || end===b || end===u || attacks(u,w,b,end,t)) return 0;
    return force(w,b,u,end,t);
  }
  let positions=0, keys=0, defenses=0;
  for(let f=0;f<7;f++){
    const l=f+(layout===0 ? 32:40), r=f+(layout===1 ? 33:41);
    for(let w=0;w<64;w++){
      if(w===l || w===r) continue;
      for(let b=0;b<64;b++){
        if(b===l || b===r || b===w || near[w*64+b] || pawn[l*64+b] || pawn[r*64+b]) continue;
        for(let u=0;u<64;u++){
          if(u===l || u===r || u===w || u===b || attacks(u,w,b,l,r)) continue;
          positions++;
          const a=advance(w,b,u,l,r), d=advance(w,b,u,r,l);
          if(a<0 || d<0 || Boolean(a)===Boolean(d)) continue;
          keys++;
          defenses+=a+d;
          emit(kind,layout,f,w,b,u,a?l:r,a+d);
        }
      }
    }
  }
  return [positions,keys,defenses];
}

function sweep(solve, kind, group, size=256){
  let h=0x811c9dc5;
  let seed=769517+100*kind+group;
  let n=0;
  const sample=[];
  const hash = v=>{h=Math.imul(h^v,16777619)>>>0;};
  const totals=solve(kind, group, (a,b,c,d,e,f,g,x)=>{
    hash(a); hash(b); hash(c); hash(d); hash(e); hash(f); hash(g); hash(x);
    n++;
    // Stratified deterministic reservoir. No engine scores used for selection.
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const idx=n<=size ? n-1 : Math.floor(n*(seed/4294967296));
    if(idx<size) sample[idx]=[a,b,c,d,e,f,g,x];
  });
  if(totals[1]!==n || sample.length!==size) throw Error('Length error');
  return {kind,group,totals,fnv1a32:h.toString(16).padStart(8,'0'),sample};
}

function checkSample(Chess, rows) {
  const notation=m=>{
    const name=s=>'abcdefgh'[s & 7]+(8-(s>>4));
    return name(m.from)+name(m.to)+(m.promotion??'');
  };
  function check(ok,why) { if(!ok) throw Error(why); }
  function safe(b) {
    for(const m of b._moves()) {
      if(m.promotion!=='q') continue;
      b._makeMove(m);
      const replies=b._moves();
      const ok=(replies.length>0 || b.isCheck()) && replies.every(move=>move.to!==m.to);
      b._undoMove();
      if(ok) return true;
    }
    return false;
  }
  function diagram([k,g,f,w,b,u]){
    const squares=Array(64).fill('1');
    squares[f+(g===0?32:40)]='P';
    squares[f+(g===1?33:41)]='P';
    squares[w]='K'; squares[b]='k'; squares[u]=' nbr'[k];
    const parts=[];
    for(let i=7;i>=0;i--) parts.push(squares.slice(8*i,8*i+8).join('').replace(/1+/g,m=>String(m.length)));
    return parts.join('/')+' w - - 0 1';
  }
  const seen=new Set();
  let legal=0, defenses=0, allReplies=0, multiple=0;
  for(const rec of rows){
    const fen=diagram(rec), game=new Chess(fen);
    check(!seen.has(fen) && !game.isCheck() && !(new Chess(fen.replace(' w ',' b '))).isCheck(),fen);
    seen.add(fen);
    const file='abcdefgh'[rec[6]%8], key=file+'6'+file+'7';
    const answers=[];
    for(const root of game._moves()){
      legal++;
      game._makeMove(root);
      const replies=game._moves();
      let good=replies.length>0;
      for(const r of replies) {
        allReplies++;
        game._makeMove(r);
        const ok=safe(game);
        game._undoMove();
        if(!ok) {good=false;break;}
      }
      if(good) answers.push([notation(root),replies.length]);
      game._undoMove();
    }
    check(game.fen()===fen && answers.length===1 && answers[0][0]===key && answers[0][1]===rec[7], fen+' '+JSON.stringify(answers));
    defenses+=rec[7];
    if(rec[7]>1) multiple++;
  }
  return {positions:seen.size,legalFirstMoves:legal,defenses,repliesExamined:allReplies,multipleDefenses:multiple};
}

export {solveShard,sweep,checkSample};
