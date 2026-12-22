// Static observations describe the displayed board. Only the supplied engine
// line is presented as a recommendation. Geometric attacks can include pins.
import { Chess } from "./assets/chess.mjs";

const piece={p:"pawn",n:"knight",b:"bishop",r:"rook",q:"queen",k:"king"};
const side=c=>c==="w"?"White":"Black";
const other=c=>c==="w"?"b":"w";
const step=c=>c==="w"?1:-1;
const ahead=(a,b,c)=>step(c)*(Number(b[1])-Number(a[1]));
const files="abcdefgh";
const distance=(a,b)=>Math.abs(a.charCodeAt(0)-b.charCodeAt(0));
const center=["d4","e4","d5","e5"];
const squares=ps=>ps.map(p=>p.square).join(", ");
const pieces=g=>g.board().flat().filter(Boolean);
const isPawn=(g,s,c)=>g.get(s)?.type==="p" && g.get(s).color===c;

export function strategyIntent(q){
  const sq=q.match(/\b([a-h][1-8])\b/i);
  if(sq && !/\b(?:play|move|push|take|capture|go to|what if|try|to [a-h][1-8])\b/i.test(q)
    && /\b(?:square|weak\w*|safe\w*|defen\w*|control\w*|attack\w*|protect\w*|hang\w*|cover\w*|target\w*|vulnerable|outpost)\b/i.test(q))
    return {type:"plan",focus:"square",square:sq[1].toLowerCase()};
  if(sq)return null;
  const topics=[
    ["safety",/\b(?:king(?:'s|’s)? (?:safety|shelter|side|expos\w*|safe|under|in danger|vulnerable)|kingside|(?:protect|defend|shield|expose|attack|safe is) (?:my |the |their )?king|pawn shield|castl\w* rights)\b/i],
    ["endgame",/\b(?:end\s?games?|pawn race|king activity|promot\w*|passers?)\b/i],
    ["outpost",/\b(?:outposts?|weak squares?|holes?)\b/i],
    ["trade",/\b(?:trad\w*|exchanges?|simplif\w*|material|imbalance\w*)\b/i],
    ["pawns",/\b(?:pawns?|isolated|doubled|structure|pawn breaks?|pawn chains?)\b/i],
    ["center",/\b(?:cent(?:er|re)|central\w*|space)\b/i],
    ["activity",/\b(?:develop\w*|activ\w*|mobil\w*|rooks?|open files?|worst piece|pieces?|positional|knights?|bishops?)\b/i]
  ];
  const focus=topics.find(([,re])=>re.test(q))?.[0];
  if(!focus)return null;
  return {type:"plan",focus,
    ...(focus==="safety" && /\b(?:their|opponent|enemy|attack (?:the |their )?king)\b/i.test(q)?{enemy:true}:{}),
    ...(focus==="outpost" && /\b(?:my|our) weak squares?\b/i.test(q)?{enemy:true}:{}),
    ...(focus==="pawns" && /\bbreaks?\b/i.test(q)?{breaks:true}:{})
  };
}

function passer(p,pawns){
  return !pawns.some(o=>o.color!==p.color && distance(p.square,o.square)<=1 && ahead(p.square,o.square,p.color)>0);
}
function fileType(g,s,c){
  const pawns=pieces(g).filter(p=>p.type==="p" && p.square[0]===s[0]);
  return !pawns.length?"open":pawns.every(p=>p.color!==c)?"half-open":"";
}

function squareNote(g,s){
  const target=g.get(s),w=g.attackers(s,"w"),b=g.attackers(s,"b");
  const occupant=target?side(target.color)+" "+piece[target.type]:"empty";
  const guard=(color,from)=>side(color)+(from.length?" covers it from "+from.join(", "):" has no direct cover")+".";
  return s+" is "+(target?"occupied by the ":"")+occupant+". "+guard("w",w)+" "+guard("b",b)+" Check pins and recaptures before relying on these counts.";
}

function pawnNote(g,pawns,us,moves,endgame,wantBreak=false){
  const own=pawns.filter(p=>p.color===us);
  const toGo=p=>ahead(p.square,p.color==="w"?"a8":"a1",p.color);
  const passed=pawns.filter(p=>passer(p,pawns)).sort((a,b)=>toGo(a)-toGo(b));
  const isolated=own.filter(p=>!own.some(o=>distance(p.square,o.square)===1));
  const doubled=own.filter(p=>own.some(o=>o!==p && o.square[0]===p.square[0]));
  const findings=[];
  if(passed.length){
    const p=passed[0],s=p.square,target=s[0]+(p.color==="w"?8:1),next=s[0]+(+s[1]+step(p.color));
    const block=g.get(next);
    findings.push(side(p.color)+" has a passed pawn on "+s+", "+ahead(s,target,p.color)+" rank"+(ahead(s,target,p.color)===1?"":"s")+" from "+target+". "+
      (block?"The "+side(block.color)+" "+piece[block.type]+" on "+next+" blocks its path.":p.color===us?"Check whether you can support the push to "+next+".":"Can you blockade it on "+next+" before it advances?"));
  }
  if(endgame && findings.length)return findings[0];
  if(doubled.length)findings.push(side(us)+" has doubled pawns on "+squares(doubled)+". Look for a capture that separates them.");
  if(isolated.length)findings.push("No friendly pawn is on a neighboring file to help "+squares(isolated)+". Use a piece to protect each isolated pawn or look to exchange it.");
  if(!findings.length){
    const weak=pawns.filter(p=>p.color!==us && !pawns.some(o=>o.color===p.color && distance(p.square,o.square)===1));
    if(weak.length)findings.push("Consider pressure on "+squares(weak)+". These isolated pawns need piece support.");
    else if(own.length){
      const supported=own.find(p=>g.attackers(p.square,us).some(s=>isPawn(g,s,us)));
      if(supported){
        const links=g.attackers(supported.square,us).filter(s=>isPawn(g,s,us));
        findings.push("Your pawn on "+supported.square+" is supported by "+links.join(" and ")+". Watch what happens to "+supported.square+" if that support moves.");
      }else findings.push(side(us)+" has no isolated or doubled pawns. Keep neighboring pawns close enough to support each other.");
    }
    else findings.push("There are no "+side(us)+" pawns to advance. Look for targets with your remaining pieces.");
  }
  const breaks=moves.filter(m=>m.piece==="p" && !m.captured && !m.promotion).map(m=>{
    const targets=pawns.filter(p=>p.color!==us && distance(m.to,p.square)===1 && ahead(m.to,p.square,us)===1);
    return targets.length?m.san+" challenges "+squares(targets):null;
  }).filter(Boolean);
  if(wantBreak)findings.unshift(breaks.length?"Candidate breaks · "+breaks.slice(0,2).join(". ")+". Check what opens after a capture.":"No legal non-capturing pawn push immediately challenges an enemy pawn.");
  else if(breaks.length)findings.push("Candidate break · "+breaks[0]+". Check what opens after a capture.");
  return findings.slice(0,2).join(" ");
}

function kingNote(g,all,us,moves){
  const k=all.find(p=>p.color===us && p.type==="k").square;
  const ring=files.split("").flatMap(f=>[+k[1]-1,+k[1],+k[1]+1].map(r=>f+r))
    .filter(s=>s!==k && distance(s,k)<=1 && +s[1]>=1 && +s[1]<=8);
  const attacked=ring.filter(s=>g.isAttacked(s,other(us)));
  const shield=ring.filter(s=>ahead(k,s,us)===1 && isPawn(g,s,us));
  const castles=moves.filter(m=>m.san.startsWith("O-O")).map(m=>m.san);
  const pressure=attacked.length?side(other(us))+" covers "+attacked.join(", ")+" next to the king. Check entry squares before opening more lines.":"No square next to this king is under direct enemy attack.";
  const text=side(us)+" king on "+k+" · "+(shield.length?"Pawn cover directly ahead on "+shield.join(", ")+". ":"No pawn screen one rank ahead. ")+pressure+
    (castles.length?" Castling is legal with "+castles.join(" or ")+". Compare the new shelter.":"");
  return {text,pressure:attacked.length};
}

function isOutpost(g,s,us,pawns){
  // A supported advanced square with no adjacent enemy pawn able to
  // challenge it by advancing on its current file.
  return ahead(us==="w"?"a1":"a8",s,us)>=4 &&
    g.attackers(s,us).some(p=>isPawn(g,p,us)) &&
    !pawns.some(p=>p.color!==us && distance(s,p.square)===1 && ahead(s,p.square,us)>0);
}

function outpostNote(g,pawns,us,moves){
  const candidates=[];
  for(const f of "decfbgah"){ // Prefer central outposts at equal reachability.
    for(const r of us==="w"?[5,6]:[4,3]){
      const s=f+r;
      if(!isOutpost(g,s,us,pawns) || g.get(s))continue;
      const route=moves.find(m=>m.to===s && "nb".includes(m.piece));
      candidates.push({s,route});
    }
  }
  const spot=candidates.find(p=>p.route) || candidates[0];
  if(!spot)return "No empty pawn-supported outpost stands out on the fifth or sixth rank from "+side(us)+"’s side. Look for an exchange that removes a pawn guarding an entry square.";
  const {s,route}=spot;
  const from=g.attackers(s,us).filter(p=>isPawn(g,p,us));
  return side(us)+" has a potential outpost on "+s+". "+(from.length===1?"A pawn on "+from[0]+" supports":"Pawns on "+from.join(" and ")+" support")+" it, and no opposing pawn can challenge it from a neighboring file. "+
    (route?"Test "+route.san+" from "+route.from+" and check whether the opponent can trade that piece.":"Check which pieces can reach or contest it.");
}

function activityNote(g,all,us,moves){
  const own=all.filter(p=>p.color===us),home=us==="w"?"1":"8";
  const rooks=moves.filter(m=>m.piece==="r" && !m.captured && m.from[0]!==m.to[0]);
  const file=rooks.find(m=>fileType(g,m.to,us));
  if(file)return "The "+file.to[0]+"-file is "+fileType(g,file.to,us)+". Test "+file.san+" from "+file.from+" and check whether the rook has an entry square.";
  const minors=own.filter(p=>"nb".includes(p.type));
  const back=minors.filter(p=>p.square[1]===home);
  const options=p=>moves.filter(m=>m.from===p.square);
  const least=(back.length?back:minors.length?minors:own.filter(p=>"rq".includes(p.type)))
    .sort((a,b)=>options(a).length-options(b).length)[0];
  if(!least)return "Your king is on "+own.find(p=>p.type==="k").square+". Compare routes toward the center and any passed pawns.";
  const legal=options(least);
  const routes=legal.filter(m=>!g.attackers(m.to,other(us)).some(s=>isPawn(g,s,other(us))));
  return "The "+piece[least.type]+" on "+least.square+" has "+legal.length+" legal move"+(legal.length===1?"":"s")+". "+
    (routes.length?"Compare "+routes.slice(0,2).map(m=>m.san).join(" and ")+" against the engine line. These squares avoid current enemy pawn attacks.":legal.length?"Every destination is currently covered by an enemy pawn. Check for a tactical justification.":"Look for a way to clear its path without weakening your king.");
}

function centerNote(g,us,moves){
  const them=other(us);
  const shared=center.filter(s=>g.isAttacked(s,us)&&g.isAttacked(s,them));
  const held=c=>center.filter(s=>isPawn(g,s,c)).join(", ")||"none";
  const loose=center.filter(s=>!g.isAttacked(s,them) && !g.get(s) && moves.some(m=>m.to===s));
  return "Central pawns · White "+held("w")+" · Black "+held("b")+". "+
    (shared.length?"Both sides cover "+shared.join(", ")+". Count the recaptures before exchanging there.":loose.length?"Consider occupying "+loose.join(" or ")+". "+side(them)+" has no direct attack on "+(loose.length===1?"that square.":"those squares."):"Look for a pawn break to challenge the opposing center.");
}

function tradeNote(all,us){
  const value={p:1,n:3,b:3,r:5,q:9,k:0};
  const diff=all.reduce((n,p)=>n+(p.color===us?1:-1)*value[p.type],0);
  const count=Math.abs(diff)+" point"+(Math.abs(diff)===1?"":"s");
  return !diff?"Material is roughly even. Compare the activity of the pieces you would trade and the pawn structure after the recapture.":
    side(us)+" is about "+count+(diff>0?" ahead. Consider trading active enemy pieces. Check that you still have a way to win afterward.":" behind. Before trading pieces, look for counterplay against the opposing king or a weak pawn.");
}

// Describe a change visible in the verified continuation, never infer the
// engine's motives. The original position and history remain untouched.
export function lineInsight(g,pv){
  const after=new Chess(g.fen());
  for(const move of pv.slice(0,3)){
    const before=new Chess(after.fen());
    const m=after.move(move),us=m.color;
    if(after.isGameOver())break;
    const lead=side(us)+"’s "+m.san+" ";
    const pawns=pieces(after).filter(p=>p.type==="p");
    const passed=pawns.find(p=>p.color===us && passer(p,pawns) && !passer({color:us,square:p.square===m.to?m.from:p.square},pieces(before).filter(o=>o.type==="p")));
    if(passed)return lead+"creates a passed pawn on "+passed.square+". Watch the square directly ahead of it.";
    if(m.piece==="p"){
      // A sliding piece behind the departing pawn must now reach the
      // square beyond it, in the same direction. Prefer freeing a bishop.
      const from=m.from;
      const sliders=before.attackers(from,us).filter(s=>"bqr".includes(before.get(s).type))
        .sort((a,b)=>Number(before.get(b).type==="b")-Number(before.get(a).type==="b"));
      for(const s of sliders){
        const f=files.indexOf(from[0])+Math.sign(files.indexOf(from[0])-files.indexOf(s[0]));
        const rank=+from[1]+Math.sign(+from[1]-s[1]);
        if(!files[f] || rank<1 || rank>8)continue;
        const beyond=files[f]+rank;
        if(after.attackers(beyond,us).includes(s))
          return lead+"opens a line for the "+piece[before.get(s).type]+" on "+s+". Trace its reach through "+from+" to "+beyond+".";
      }
    }
    if(m.piece==="r" && m.from[0]!==m.to[0] && fileType(after,m.to,us))return lead+"brings the rook to the "+fileType(after,m.to,us)+" "+m.to[0]+"-file.";
    if(m.piece==="n" && isOutpost(after,m.to,us,pawns))
      return lead+"occupies an outpost. A pawn supports "+m.to+" and no opposing pawn on a neighboring file can advance to challenge it.";
    const defended=pieces(after).find(p=>p.color===us && p.type!=="k" && p.square!==m.to && before.get(p.square)?.color===us && before.isAttacked(p.square,other(us)) &&
      !before.isAttacked(p.square,us) && after.attackers(p.square,us).includes(m.to));
    if(defended)return lead+"adds cover to the previously undefended "+piece[defended.type]+" on "+defended.square+".";
  }
  return "";
}

export function strategy(g,{focus,square,enemy,breaks}={},pv=[]){
  const all=pieces(g),us=g.turn(),pawns=all.filter(p=>p.type==="p");
  const moves=g.moves({verbose:true});
  const endgame=all.filter(p=>"qrbn".includes(p.type)).length<=4 && !all.some(p=>p.type==="q");
  const safety=enemy?kingNote(g,all,other(us),[]):kingNote(g,all,us,moves);
  const primary=focus || (endgame?"endgame":safety.pressure?"safety":pawns.some(p=>passer(p,pawns))?"pawns":"activity");
  const notes={
    square:()=>squareNote(g,square),
    safety:()=>safety.text,
    pawns:()=>pawnNote(g,pawns,us,moves,false,breaks),
    center:()=>centerNote(g,us,moves),
    trade:()=>tradeNote(all,us),
    activity:()=>activityNote(g,all,us,moves),
    outpost:()=>outpostNote(g,pawns,enemy?other(us):us,enemy?[]:moves),
    endgame:()=>endgame?(pawns.length?pawnNote(g,pawns,us,moves,true):tradeNote(all,us))+" "+activityNote(g,all,us,moves):
      "Consider what an exchange would leave behind. "+tradeNote(all,us)+" "+pawnNote(g,pawns,us,moves,true)
  };
  const first=pv.length?new Chess(g.fen()).move(pv[0]):null;
  const priority=first?.san.endsWith("#")?"Mate comes first · "+first.san+" ends the game.":g.inCheck()?"Answer the check first. Only a legal escape, block or capture will do.":"";
  const note=priority && !focus?"":notes[primary]();
  const secondary=!focus && !priority && primary!=="endgame"?(primary==="activity"?notes.center():notes.activity()):"";
  const text=[priority,note,secondary].filter(Boolean).join("\n\n");
  const marks=[...new Set((note.match(/\b[a-h][1-8]\b/g)||[]))].slice(0,5);
  if(!marks.length && first)marks.push(first.from,first.to);
  return {text,marks};
}
