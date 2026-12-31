import { Chess } from "./assets/chess.mjs";

const names={w:"White",b:"Black",p:"pawn",n:"knight",bPiece:"bishop",r:"rook",q:"queen",k:"king"};
const piece=t=>t==="b"?names.bPiece:names[t];
const mark=r=>r.number+r.san;
const list=a=>a.join(", ")||"none";
const levels=[
  ["Under 800","Piece safety","Name the moving piece and point to every enemy piece that can take it.","Move the pieces on the board. Find one safe reply before looking at the line.",2],
  ["800–1199","Threat recognition","Look for checks first, then captures. Which threat must be answered immediately?","Predict the reply and your next move. Reset and repeat without the arrows.",3],
  ["1200–1599","Candidate moves","Compare a forcing move with a move that improves your least active piece, where legal.","Write down two candidates if available. Calculate each through the first exchange and check the material balance.",4],
  ["1600–1999","Counterplay","Switch sides mentally. Find the most disruptive reply before trusting your preferred plan.","Calculate two branches without moving pieces. Identify the first point where your opponent can change plans.",6],
  ["2000+","Critical evaluation","Test the move order against intermediate checks, defensive resources and transitions to a different pawn structure.","Annotate the resulting position from memory. Compare your evaluation with a deeper search and identify the first divergence.",10]
];

export function profile(academy,elo,override=""){
  const valid=n=>Number.isInteger(n)&&n>=100&&n<=4000;
  const rating=valid(academy)?academy:/^\d{3,4}$/.test(elo)&&valid(+elo)?+elo:null;
  const source=rating===null?"Rating unknown":(valid(academy)?"Academy ":"PGN side ")+rating;
  const index=override!==""?Number(override):rating===null?1:[800,1200,1600,2000,Infinity].findIndex(n=>rating<n);
  return {index,source};
}

function structure(board,color){
  const pawns=board.filter(p=>p.color===color&&p.type==="p").map(p=>p.square);
  const near=(a,b)=>Math.abs(a.charCodeAt(0)-b.charCodeAt(0));
  const isolated=pawns.filter(a=>!pawns.some(b=>near(a,b)===1));
  const passed=pawns.filter(a=>!board.some(b=>b.color!==color&&b.type==="p"&&near(a,b.square)<=1&&
    (color==="w"?b.square[1]>a[1]:b.square[1]<a[1])));
  const doubled=pawns.filter(a=>pawns.some(b=>b!==a&&a[0]===b[0]));
  const plan=passed.length?"Check the route of the passed pawn on "+passed[0]+" and whether its advance can be supported.":
    isolated.length?"Check how the pawn on "+isolated[0]+" can be defended or exchanged without tying down a piece.":
    doubled.length?"Look for a capture that separates the pawns on the "+doubled[0][0]+"-file.":
    pawns.length?"Before pushing "+pawns[0]+", identify the squares it would stop protecting.":
    "With no pawns, check which pieces can still create mating threats.";
  return [names[color]+" · "+pawns.length+" pawns. Isolated — "+list(isolated)+". Doubled — "+list(doubled)+". Passed — "+list(passed)+".",names[color]+" · "+plan];
}

function inspect(fen,lan){
  const g=new Chess(fen),m=g.move(lan),enemy=g.turn(),replies=g.moves();
  const attacks=g.attackers(m.to,enemy),guards=g.attackers(m.to,m.color);
  const targets=g.board().flat().filter(p=>p&&p.color===enemy&&p.type!=="p"&&g.attackers(p.square,m.color).includes(m.to))
    .map(p=>piece(p.type)+" on "+p.square);
  const action=m.isKingsideCastle()||m.isQueensideCastle()?"castles":piece(m.piece)+" from "+m.from+" to "+m.to;
  const effect=g.isCheckmate()?"Checkmate.":g.isStalemate()?"Stalemate.":g.inCheck()?"Check. "+replies.length+" legal replies.":
    targets.length>1?"Fork geometry. Verify whether both threats are real.":m.promotion?"Promotion.":m.captured?"Check for a recapture.":"Check what the move leaves behind.";
  return {g,m,replies,targets,attacks,guards,effect,
    text:m.san+" · "+action+(m.captured?", taking a "+piece(m.captured):"")+(m.promotion?", promoting to "+piece(m.promotion):"")+". "+effect};
}
// Compare legal replies on both branches without treating a pseudo-attack as a capture.
function contrast(a,b,index){
  const legal=x=>x.g.moves({verbose:true});
  const one=legal(a),two=legal(b);
  const difference=(first,second)=>first.filter(m=>(m.captured||/[+#]/.test(m.san))&&
    !second.some(n=>n.lan===m.lan&&n.captured===m.captured&&n.san.match(/[+#]$/)?.[0]===m.san.match(/[+#]$/)?.[0])).map(m=>m.san);
  const removed=difference(one,two),added=difference(two,one);
  const mate=removed.find(s=>s.endsWith("#"));
  const order=s=>s.endsWith("#")?0:s.endsWith("+")?1:2;
  const sample=arr=>arr.sort((x,y)=>order(x)-order(y)).slice(0,index+1).join(", ");
  const result=[];
  if(mate&&!b.replies.some(s=>s.endsWith("#"))){
    result.push(["King safety",a.m.san+" permits "+mate+". After "+b.m.san+" the opponent has no mate in one."]);
  }
  if(removed.length)result.push(["Reply comparison","After "+a.m.san+", the opponent can play "+sample(removed)+". "+(removed.length===1?"That move with the same effect is":"Those moves with the same effects are")+" absent from the forcing replies after "+b.m.san+"."]);
  if(added.length)result.push(["Counterplay","Check "+sample(added)+" against "+b.m.san+". These forcing options appear in the recommended branch."]);
  if(!result.length)result.push(["Calculation","Both moves allow the same checks and captures with the same immediate effects. Compare the quieter replies and piece activity before deciding."]);
  return result;
}

// Track which squares the moved piece now influences, including defended pieces.
function influence(start,x,index){
  const squares="abcdefgh".split("").flatMap(file=>Array.from("12345678",rank=>file+rank));
  const controls=(game,from,s)=>game.attackers(s,x.m.color).includes(from);
  const gained=[],released=[];
  for(const s of squares){
    const was=controls(start,x.m.from,s),now=controls(x.g,x.m.to,s);
    if(now&&!was)gained.push(s);
    if(was&&!now)released.push(s);
  }
  const label=(s,game)=>{
    const p=game.get(s);
    return p?piece(p.type)+" on "+s:s;
  };
  const show=(arr,g)=>arr.sort((a,b)=>Number(!!g.get(b))-Number(!!g.get(a))).slice(0,index+2).map(s=>label(s,g));
  return x.m.san+" · New attacks by the moving piece — "+(gained.length?list(show(gained,x.g)):"none")+
    " · Squares it stops covering — "+(released.length?list(show(released,start)):"none")+".";
}

function refutation(x){
  const game=new Chess(x.fen);
  game.move(x.played);
  return game.move(x.refutation).san;
}
export function decisions(rows,side){
  return rows.map((r,i)=>({...r,i})).filter(r=>r.side===side).sort((a,b)=>b.loss-a.loss||a.i-b.i);
}
export function analyze(rows,own,r,index,depth,engine){
  const [range,skill,cue,exercise,n]=levels[index],color=names[r.side];
  const start=new Chess(r.fen),board=start.board().flat().filter(Boolean);
  const white=structure(board,"w"),black=structure(board,"b");
  const a=inspect(r.fen,r.played),b=inspect(r.fen,r.bestU),same=r.played===r.bestU;
  const reply=r.refutation?refutation(r):null;
  const legal=start.moves(),checks=legal.filter(s=>/[+#]/.test(s)),takes=legal.filter(s=>s.includes("x"));
  const mate=a.replies.find(s=>s.endsWith("#"));
  const book=rows.map(x=>x.note?.match(/^Opening line · (.+?)(?: The moved piece|$)/)?.[1])
    .find(s=>s&&s!=="the opening catalogue");
  const errors=own.filter(x=>x.needsReview ?? x.loss>=0.65);
  const matches=own.filter(x=>x.played===x.bestU);
  const focus=mate?"mate prevention":start.inCheck()?"escaping check":b.g.isCheckmate()?"finishing the attack":
    b.targets.length>1?"double attacks":a.attacks.length&&!a.guards.length?"loose pieces":
    board.every(p=>"kp".includes(p.type))?"king activity and pawn races":b.m.captured?"exchange calculation":
    b.g.inCheck()?"forcing play":"piece placement";
  const drill=mate?"Find every square the king could escape to after "+mate+". Which defender could have prevented that check?":
    start.inCheck()?"Group the legal replies by king move, capture and block.":
    b.g.isCheckmate()?"Verify why the king cannot move and why the check cannot be blocked or captured.":
    b.targets.length>1?"Trace both attacks from "+b.m.to+". Can one reply answer both?":
    a.attacks.length?"Trace the attack from "+a.attacks[0]+" to "+a.m.to+". Test whether the capture is legal and safe.":
    "Cover the destination of "+r.best+". Work out which squares the "+piece(b.m.piece)+" would control from "+b.m.to+".";
  const line=r.line.slice(0,n),alt=r.candidates?.[1]?.split(" ").slice(0,n).join(" ");
  const comparison=same?"The played move matches the first engine choice.":r.san+" gives "+r.afterText+" compared with "+r.best+" at "+r.bestText+".";
  const diff=own[0]===r?(errors.length?"Largest recorded loss for "+color+".":"No move by "+color+" reached the inaccuracy threshold."):"Selected decision for "+color+".";
  const target=x=>x.targets.length?"Direct attacks on "+list(x.targets)+".":"No direct attack on an enemy king or non-pawn piece by the arriving piece.";
  const timing=index<2?"Use rapid for the full drill. In blitz, scan the king and the destination square.":"Use classical or rapid for calculation. In blitz, rehearse the first decision only.";
  const theory=board.every(p=>"kp".includes(p.type))?"Count king moves as well as pawn moves. A king on the promotion route can stop a passed pawn.":
    "An isolated pawn has no friendly pawn on a neighboring file. A passed pawn has no enemy pawn ahead on its own or either neighboring file. Pieces can still block it.";
  return [
    ["Overview",["Game",color+" played "+mark(r)+". "+diff+" Study "+focus+" through "+skill.toLowerCase()+"."],
      ["Record",own.length+" moves by "+color+" · "+matches.length+" first choices · "+errors.length+" flagged at depth "+depth+". "+(book?"Opening match — "+book+".":"Named opening unconfirmed.")]],
    ["Strategic architecture",["Position",white[0]],["Position",black[0]],["Theory",theory],["Activity",influence(start,a,index)],...(same?[]:[["Alternative",influence(start,b,index)]]),["Plan",white[1]],["Plan",black[1]]],
    ["Tactical landscape",["Before",legal.length+" legal moves. Checks — "+list(checks)+". Captures — "+list(takes)+"."],
      ["Played",a.text+" "+target(a)],...(same?[]:[["Candidate",b.text+" "+target(b)]]),
      ["Reply",mate?"Mate in one is available with "+mate+".":reply?"Crownforge found "+reply+" against "+r.san+".":a.replies.length?"Legal checks after "+r.san+" — "+list(a.replies.filter(s=>/[+#]/.test(s)))+".":"No legal reply."]],
    ["Player psychology & cognitive demands",["Interpretation",start.inCheck()?"The need to answer check can narrow attention to king moves. Check captures and blocks too.":
      mate?"A plan on one wing can distract from a threat to the king. Reconstruct the path of "+mate+".":a.m.captured?"Counting the captured piece first can hide the cost of the reply. Recount material after the exchanges.":"Fixating on the destination can obscure what changes on "+a.m.from+". Recheck lines through that square."],
      ["Reflection",cue+" The moves alone cannot establish intent, stress or time pressure."]],
    ["Practical application & training",["Drill",legal.length===1?"Play the forced response and calculate what comes next.":exercise],["Position task",drill],["Retest","Replay "+mark(r)+" tomorrow. Name the idea and predict "+(line.length>1?"the first reply":"the move")+" before opening the engine line."]],
    ["Engine vs human perspective",["Crownforge "+engine,"Depth "+depth+" · Scores favor White when positive. "+comparison],
      ["Engine line",line.join(" ")+" · A sample continuation at this depth."],
      ...(alt?[["Alternative",alt+" · Second engine line. Compare the replies before treating it as interchangeable."]]:[]),
      ["Human approach",legal.length===1?"Only one legal move. Go back a turn to look for a choice.":index<2?"Start with the "+piece(b.m.piece)+" on "+b.m.from+". Can you explain "+r.best+" without memorizing the line?":
      "Reconstruct the position after "+line.join(" ")+". Compare king safety and pawn targets before calculating further."],
      ["Game",r.reply?"Actual reply to "+r.san+" — "+r.reply+".":"No subsequent move recorded."]],
    ["Common errors & corrections",...(errors.length?errors.slice(0,3).map(x=>[x.label,mark(x)+" · "+x.reason+(x.refutation?" Test "+refutation(x)+".":"")]):[["Engine","No flagged errors for this side at the selected depth."]]),
      ["Correction",mate?"Look for the opponent’s mating checks before releasing the "+piece(a.m.piece)+".":a.m.captured?"Calculate recaptures on "+a.m.to+" before counting the material gained.":"Compare your king’s safety before and after "+r.san+"."]],
    ["Ideal player profile",["Coaching level",range+" · "+skill+". "+timing],["Practice fit",checks.length||takes.length?"For tactical players, test forcing moves first. For positional players, verify the plan survives the opponent’s sharpest reply.":"Without an immediate check or capture, compare piece activity. Players used to forcing lines can practice finding quiet moves."]],
    ["Pros & cons",["Study focus","Benefits and limits of training with "+mark(r)+"."],
      ["Pro",legal.length+" legal "+(legal.length===1?"move makes this a forced-response exercise.":"moves allow candidate comparison.")],
      ["Pro",checks.length+" checks and "+takes.length+" captures give a concrete way to verify the initial scan."],
      ["Pro",same?"Reconstructing a first choice tests whether the idea is repeatable.":"Comparing "+r.san+" and "+r.best+" isolates the decision at the same position."],
      ["Pro",r.reply?"The recorded reply "+r.reply+" lets you compare prediction with play.":"The final position can be reconstructed without later moves influencing the exercise."],
      ["Con","Depth "+depth+" can miss longer resources."],["Con",alt?"The second line may have a very different evaluation.":"A single displayed line cannot rank other defenses."],
      ["Con","Attack counts include pinned pieces. Verify legal moves before counting defenders."],["Con",own.length+" decisions from one game cannot establish a lasting weakness."]],
    ["What makes this position distinctive",["Before "+mark(r),start.inCheck()?"The king is already in check. Any plan has to resolve it first.":"The king is not in check. "+(checks.length?"A check is available, but compare the resulting position.":"There is no immediate checking move.")],
      ["After "+r.san,a.m.to+" · Enemy attackers — "+list(a.attacks)+". Friendly defenders — "+list(a.guards)+"."],
      ...(same?[]:[["After "+r.best,b.m.to+" · Enemy attackers — "+list(b.attacks)+". Friendly defenders — "+list(b.guards)+"."]]),
      ...(same?[]:contrast(a,b,index)),
      ["Context","Historical trends and move popularity are unknown from this game alone."]],
    ["Final verdict",["Keep",matches.length?"Revisit "+mark(matches.slice().sort((x,y)=>x.i-y.i)[0])+" and explain why it matched the engine.":"Use "+mark(r)+" as a baseline for "+skill.toLowerCase()+"."],
      ["Next game",errors.length?"Prioritize "+mark(errors[0])+". Compare it with "+errors[0].best+" before replaying the rest.":"Test the same decisions at greater depth before drawing conclusions."],
      ["Habit",cue]]
  ];
}

// One compact, serializable lesson per reviewed side. No second engine search.
export function lesson253(rows,side,index,depth){
  const own=decisions(rows,side);
  if(!own.length)return null;
  const [range,skill,,exercise,n]=levels[index];
  const missed=own.filter(r=>(r.needsReview ?? r.loss>=.65) && r.bestU!==r.played);
  const matches=own.filter(r=>r.bestU===r.played);
  const picks=missed.length?missed:matches.length?matches:own;
  const moments=[];
  const seen=new Set();
  for(const r of picks){
    const key=r.fen.split(" ").slice(0,4).join(" ");
    if(seen.has(key))continue;
    const position=new Chess(r.fen);
    if(position.moves().length<2)continue;
    const played=position.move(r.played);
    const alternative=new Chess(r.fen);
    const best=alternative.move(r.bestU);
    const same=r.played===r.bestU;
    const mate=position.moves().find(m=>m.endsWith("#"));
    const theme=mate&&!alternative.moves().some(m=>m.endsWith("#"))?"Stop mate":
      best.san.endsWith("#")?"Finish the attack":best.promotion?"Promotion":
      best.captured?"Captures":best.san.endsWith("+")?"Forcing checks":
      ["O-O","O-O-O"].includes(best.san)?"Castling":"Piece placement";
    const question=theme==="Stop mate"&&index<2?"After "+played.san+", which enemy check leaves your king with no escape?":[
      played.piece==="k"?"After "+played.san+", which escape squares does your opponent control? Which checks should you watch for?":
      "Which enemy pieces can take the "+piece(played.piece)+" after it lands on "+played.to+"?",
      "After "+played.san+", what checks and captures would you look for as "+names[position.turn()]+"?",
      "What other candidate would you compare with "+played.san+"? Calculate a reply to each.",
      "What is the strongest counterplay after "+played.san+", and how would you meet it?",
      "Evaluate the position after "+played.san+". Which move order or transition would change your assessment?"
    ][index];
    const evidence=theme==="Stop mate"?played.san+" allows "+mate+". "+best.san+" removes the immediate mate.":
      theme==="Finish the attack"?best.san+" is checkmate.":
      best.captured?best.san+" takes the "+piece(best.captured)+" on "+best.to+". Check for a recapture.":
      best.san.endsWith("+")?best.san+" forces a response to check.":
      "Trace the "+piece(best.piece)+" from "+best.from+" to "+best.to+" and compare the squares it controls.";
    const line=(r.line||[]).slice(0,n).join(" ");
    const lesson=(same?"You found the engine’s first choice. ":"Crownforge preferred "+best.san+". ")+evidence+
      (index>=2&&line?" Line at depth "+depth+" · "+line:"");
    seen.add(key);
    moments.push({ply:r.i+1,san:played.san,number:r.number,best:best.san,theme,question,lesson});
    if(moments.length>=[1,2,3,3,4][index])break;
  }
  const first=moments[0];
  const summary=names[side]+" · "+matches.length+" of "+own.length+" moves matched Crownforge’s first choice at depth "+depth+". "+
    (first?(missed.length?"Revisit ":"Reconstruct ")+first.number+first.san+" · "+first.theme+".":"Only forced replies to study here.");
  const drill=first?exercise:"Switch sides to look for a position with more than one legal move.";
  return {version:1,range,skill,summary,drill,moments};
}

export function mount(root,{rows,side,academy,elo,depth,engine,jump,openDaily}){
  const own=decisions(rows,side);
  root.replaceChildren();
  const put=(parent,tag,value,cls)=>{
    const el=document.createElement(tag);
    el.textContent=value;
    if(cls)el.className=cls;
    parent.append(el);
    return el;
  };
  put(root,"style",`
#report239{margin-block:1rem;min-width:0;overflow-wrap:anywhere;line-height:1.55;text-align:left}
#report239 .brief253{padding:1rem;border-radius:.8rem;background:color-mix(in srgb,currentColor 5%,transparent);margin-bottom:1rem}
#report239 .brief253 .turns253{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr));gap:.85rem}
#report239 .brief253 p{margin:.35rem 0 .65rem}
#report239 .brief253 button{min-height:48px;white-space:normal}
#report239 h3{margin:0 0 .3rem;font-size:1.25rem}
#report239 .choices239{display:flex;flex-wrap:wrap;align-items:end;gap:.7rem;margin:.85rem 0}
#report239 label{display:grid;gap:.25rem;flex:1 1 12rem;min-width:0;font-size:.9rem}
#report239 :is(button,select){min-height:46px;max-width:100%;min-width:0;font-size:1rem}
#report239 select{width:100%}
#report239 details{border-top:1px solid currentColor;border-color:color-mix(in srgb,currentColor 19%,transparent);padding:.15rem 0}
#report239 summary{cursor:pointer;padding:.8rem .1rem;font-weight:650;line-height:1.45}
#report239 p{max-width:75ch;margin:.1rem 0 .95rem;line-height:1.6;font-size:1rem;color:inherit}
#report239 strong{display:block;font-size:.85rem;letter-spacing:.02em}
#report239 :focus-visible{outline:2px solid currentColor;outline-offset:2px}
@media(max-width:600px){#report239 button{width:100%}#report239{padding:.85rem}}
  `);
  put(root,"h3","Game analysis · "+names[side]);
  if(!own.length){
    put(root,"p","No moves recorded for this side. Change My side to review the other player.");
    return;
  }
  const info=put(root,"div","");
  info.setAttribute("aria-live","polite");
  const bar=put(root,"div","","choices239");
  function select(label,items){
    const el=put(put(bar,"label",label),"select","");
    items.forEach(([value,name])=>put(el,"option",name).value=value);
    return el;
  }
  const move=select("Decision",own.slice().sort((a,b)=>a.i-b.i).map(r=>[r.i,mark(r)+" · "+r.label]));
  move.value=String(own[0].i);
  const level=select("Coaching level",[["","Automatic"],...levels.map(([name],i)=>[i,name])]);
  const button=put(bar,"button","Show on board");
  button.type="button";
  button.onclick=()=>jump(+move.value);
  const brief=put(root,"section","","brief253");
  const body=put(root,"div","");
  function render(){
    const {index,source}=profile(academy,elo,level.value);
    const current=own.find(r=>r.i===+move.value);
    info.textContent=source+" · "+(level.value?"Manual":source==="Rating unknown"?"Default":"Automatic")+" · "+levels[index][0]+" · "+levels[index][1];
    if(brief.dataset.level!==String(index)){
      const lesson=lesson253(rows,side,index,depth);
      brief.replaceChildren();
      put(brief,"h3","Your next practice");
      put(brief,"p",lesson.summary);
      const turns=put(brief,"div","","turns253");
      for(const m of lesson.moments){
        const card=put(turns,"div","");
        const revisit=put(card,"button","Review "+m.number+m.san);
        revisit.type="button";
        revisit.onclick=()=>{move.value=String(m.ply-1);render();jump(m.ply-1)};
        put(card,"p",m.question);
        const reveal=put(card,"button","Show the idea");
        reveal.type="button";
        const answer=put(card,"p",m.lesson);
        answer.hidden=true;
        answer.id="lesson253-"+m.ply;
        reveal.setAttribute("aria-controls",answer.id);
        reveal.setAttribute("aria-expanded","false");
        reveal.onclick=()=>{
          answer.hidden=!answer.hidden;
          reveal.setAttribute("aria-expanded",String(!answer.hidden));
          reveal.textContent=answer.hidden?"Show the idea":"Hide the idea";
        };
      }
      put(brief,"strong",lesson.skill+" drill");
      put(brief,"p",lesson.drill);
      if(openDaily){
        const train=put(brief,"button","Open today’s plan in My Coach","dailyLink254");
        train.type="button";
        train.onclick=openDaily;
      }
      brief.dataset.level=String(index);
    }
    const expanded=Array.from(body.children,d=>d.open);
    body.replaceChildren();
    analyze(rows,own,current,index,depth,engine).forEach(([title,...entries],i)=>{
      const section=put(body,"details","");
      section.open=expanded[i]??(i===0);
      put(section,"summary",(i+1)+". "+title);
      entries.forEach(([label,value])=>{
        const p=put(section,"p","");
        put(p,"strong",label);
        p.append(value);
      });
    });
  }
  move.onchange=level.onchange=render;
  render();
}
