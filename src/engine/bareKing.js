// Short endgame proof for the board worker. KQK and KRK already have exact
// distances in WASM. With an extra piece, a high evaluation (e.g. promoting a
// second queen) can hide a faster quiet mate. Search every legal king escape.
const king = [-17,-16,-15,-1,1,15,16,17];
const steps = {
  k: king, q: king, r: [-16,-1,1,16], b: [-17,-15,15,17],
  n: [-33,-31,-18,-14,14,18,31,33], p: [16]
};
const index = s => s.charCodeAt(0)-97 + 16*(Number(s[1])-1);
const name = i => 'abcdefgh'[i&7] + ((i>>4)+1);
const adjacent = (a,b) => Math.abs((a&7)-(b&7))<=1 && Math.abs((a>>4)-(b>>4))<=1;

export function bareKingMate(game, milliseconds) {
  const pieces = game.board().flat().filter(Boolean);
  const [,turn,rights,ep,half] = game.fen().split(' ');
  if (pieces.length!==4 || rights!=='-' || ep!=='-') return null;
  const men = pieces.filter(p=>p.type!=='k');
  const side = men[0].color;
  if (men[1].color!==side) return null;
  const us = pieces.find(p=>p.type==='k' && p.color===side);
  const them = pieces.find(p=>p.type==='k' && p.color!==side);
  // 0x88 squares, flipped so the attacking pawns always advance by 16.
  const flip = side==='w'?0:112;
  const sq = [us,...men].map(p=>index(p.square)^flip);
  const type = ['k',...men.map(p=>p.type)];
  const target = index(them.square)^flip;
  const occupied = t => sq[0]===t || sq[1]===t || sq[2]===t;
  const uci = (a,b,p='') => name(a^flip)+name(b^flip)+p;
  function covered(t) {
    if (adjacent(sq[0],t)) return true;
    for (let i=1;i<=2;i++) {
      const a=sq[i], kind=type[i];
      if (a<0 || a===t) continue; // missing or taken by the defending king
      const dx=(t&7)-(a&7), dy=(t>>4)-(a>>4);
      if (kind==='p') { if (dy===1 && Math.abs(dx)===1) return true; continue; }
      if (kind==='n') { if (Math.abs(dx*dy)===2) return true; continue; }
      if (dx===0 || dy===0) { if (kind==='b') continue; }
      else if (kind==='r' || Math.abs(dx)!==Math.abs(dy)) continue;
      const step=Math.sign(dx)+16*Math.sign(dy);
      let b=a+step;
      while (b!==t && !occupied(b)) b+=step;
      if (b===t) return true;
    }
    return false;
  }

  const deadline=performance.now()+milliseconds;
  const misses=new Map(), expired=Symbol();
  let nodes=0;
  function defend(kingAt,left,clock) {
    if ((++nodes&2047)===0 && performance.now()>=deadline) throw expired;
    if (!left && !covered(kingAt)) return null;
    let longest=null;
    for (const step of king) {
      const to=kingAt+step;
      if ((to&0x88) || covered(to)) continue;
      if (!left || clock>=100) return null;
      const victim=sq.indexOf(to);
      if (victim>=0) sq[victim]=-1;
      const reply=attack(to,left-1,victim>=0?0:clock+1);
      if (victim>=0) sq[victim]=to;
      if (!reply) return null;
      if (!longest || reply.length>=longest.length) longest=[uci(kingAt,to),...reply];
    }
    return longest || (covered(kingAt)?[]:null);
  }
  function attack(kingAt,left,clock) {
    if (clock>=100) return null;
    // Only cache refutations. Include captures, promotions and the draw clock
    // when the fifty-move boundary can be reached within the horizon.
    let key=kingAt*128+sq[0];
    for (let i=1;i<=2;i++) key=key*768+('pnbrq'.indexOf(type[i])*128+sq[i]+1);
    key=key*101+(clock>=90?clock:0);
    if (misses.get(key)>=left) return null;
    for (let i=0;i<=2;i++) {
      const from=sq[i],kind=type[i];
      if (from<0) continue;
      const reach=kind==='p'?((from>>4)===1?2:1):kind==='k'||kind==='n'?1:7;
      for (const step of steps[kind]) {
        for (let j=1;j<=reach;j++) {
          const to=from+step*j;
          if ((to&0x88) || to===kingAt || occupied(to) || (i===0&&adjacent(to,kingAt))) break;
          sq[i]=to;
          const promote=kind==='p' && (to>>4)===7;
          for (const next of promote?'qrbn':kind) {
            type[i]=next;
            const reply=defend(kingAt,left-1,kind==='p'?0:clock+1);
            type[i]=kind;
            if (reply) {
              sq[i]=from;
              return [uci(from,to,promote?next:''),...reply];
            }
          }
          sq[i]=from;
        }
      }
    }
    if (misses.size<80000) misses.set(key,left);
    return null;
  }
  try {
    for (let depth=side===turn?1:2;depth<=10;depth+=2) {
      const pv=(side===turn?attack:defend)(target,depth,Number(half));
      if (pv?.length) return {pv,bestMove:pv[0],depth,nodes,mateIn:(side===turn?1:-1)*Math.ceil(pv.length/2)};
    }
  } catch (error) {
    if (error!==expired) throw error;
  }
  return null;
}
