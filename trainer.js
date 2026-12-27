import {Chess} from "./assets/chess.mjs";
import {profile} from "./report239.js";

const prompts=[
  "Is your king safe? Look one move ahead for a check or a free piece.",
  "Look for checks and captures. Predict the reply before you move.",
  "Compare a forcing move with a quiet improvement. Calculate 3–5 half-moves.",
  "Compare two plans through the first exchange. Look for a reply that interrupts your plan.",
  "Calculate competing branches to a stable position. Test move orders, defensive resources and endgame transitions."
];
const exercises={
  "Missed threat":"Switch sides. Name every check and capture before defending.",
  "Missing candidate":"Find a check, a capture and a quiet move if available. Compare them.",
  "Calculation":"Replay the first point where your line diverged. Find the strongest intermediate move.",
  "Evaluation":"At the end of each line, compare material, activity and king safety.",
  "Clock pressure":"Identify the last position where a longer think would have helped.",
  "Plan worked":"Explain which defensive resource your move accounted for."
};
const days=[1,3,7,14,30];
export function schedule(previous,pass,now){
  const fresh=!previous||previous.due<=now;
  const stage=pass?Math.min(4,(previous?.stage??-1)+Number(fresh)):0;
  return {stage,due:pass&&!fresh?previous.due:now+days[stage]*86400000};
}
export function moments(rows,side){
  // Compress already decisive scores so large swings in won positions don't dominate.
  return rows.flatMap((r,i)=>{
    if(r.side!==side)return [];
    const swing=Math.abs(Math.tanh(r.before/4)-Math.tanh(r.after/4));
    const mate=/#/.test(r.best+r.san)||Math.abs(r.after)>=99&&Math.abs(r.before)<99;
    const strong=/Brilliant|Great move/.test(r.label);
    const transition=rows[i-1]?.label==="Opening theory"&&r.label!=="Opening theory";
    const score=swing+Number(mate)*1.2+Number(strong)*.75+Number(transition)*.18+
      (/\+/.test(rows[i-1]?.san||"") ? .15 : 0);
    return [{...r,i,score}];
  }).sort((a,b)=>b.score-a.score||a.i-b.i);
}
export function inspect(fen){
  const g=new Chess(fen),pieces=g.board().flat().filter(Boolean);
  const describe=c=>{
    const enemy=c==="w"?"b":"w",own=pieces.filter(p=>p.color===c);
    const points=own.reduce((s,p)=>s+({p:1,n:3,b:3,r:5,q:9,k:0})[p.type],0);
    const squares=Array.from({length:64},(_,i)=>"abcdefgh"[i%8]+(1+Math.floor(i/8)));
    const controlled=squares.filter(s=>g.isAttacked(s,c));
    const king=own.find(p=>p.type==="k").square;
    const danger=squares.filter(s=>Math.abs(s.charCodeAt(0)-king.charCodeAt(0))<=1&&
      Math.abs(s[1]-king[1])<=1&&s!==king&&g.isAttacked(s,enemy));
    const pawns=own.filter(p=>p.type==="p");
    const loose=own.filter(p=>p.type!=="k"&&g.isAttacked(p.square,enemy)&&!g.isAttacked(p.square,c));
    const home=own.filter(p=>"nb".includes(p.type)&&p.square[1]===(c==="w"?"1":"8"));
    return (c==="w"?"White":"Black")+" · "+points+" material points · "+pawns.length+" pawns · "+
      controlled.length+" squares attacked, "+controlled.filter(s=>c==="w"?s[1]>4:s[1]<5).length+
      " across halfway · Center: "+(controlled.filter(s=>/^[de][45]$/.test(s)).join(", ")||"none")+
      " · Attacked squares around king: "+(danger.join(", ")||"none")+
      " · Attacked without direct cover: "+(loose.map(p=>p.square).join(", ")||"none")+
      " · Minor pieces on back rank: "+home.length;
  };
  return [describe("w"),describe("b")];
}
export function compare(r,branch){
  const game=new Chess(r.fen);
  const moves=branch.map(m=>game.move(m).san);
  const lines=[r.line,...(r.candidates||[]).map(s=>s.split(" "))];
  if(r.refutation){
    const played=new Chess(r.fen);
    played.move(r.played);
    lines.push([r.san,played.move(r.refutation).san]);
  }
  const line=lines.find(l=>l[0]===moves[0]&&l.length>1)||lines.find(l=>l[0]===moves[0]);
  const divergence=line?moves.findIndex((m,i)=>line[i]&&line[i]!==m):-1;
  return {moves,line,divergence,fen:game.fen(),top:moves[0]===r.best};
}
const put=(parent,tag,value="",cls="")=>{
  const node=document.createElement(tag);
  node.className=cls;
  node.textContent=value;
  parent.append(node);
  return node;
};
function button(parent,label,fn){
  const b=put(parent,"button",label);
  b.type="button";
  b.onclick=fn;
  return b;
}
export function mountTrainer(root,{rows,side,academy,elo,temporary,depth,show,savedOnly=false}){
  root.replaceChildren();
  const ranked=moments(rows,side);
  root.classList.add("practice240");
  root.hidden=!savedOnly&&!ranked.length;
  if(root.hidden)return;
  const key=!temporary&&window.academyLocalProfile&&window.academyLocalProfile!=="guest"
    ?"gm-review-practice:"+window.academyLocalProfile:null;
  let history=[];
  try{
    const saved=key&&JSON.parse(localStorage.getItem(key));
    if(Array.isArray(saved))history=saved.filter(x=>x?.row?.fen&&Object.hasOwn(exercises,x.cause)).slice(0,80);
  }catch{}
  if(savedOnly&&!history.length){root.hidden=true;return;}
  const due=history.filter(x=>x.due<=Date.now()).sort((a,b)=>a.due-b.due);
  put(root,"style",`
.practice240{margin:12px 0;line-height:1.45;min-width:0;overflow-wrap:anywhere}
.practice240 .actions{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
.practice240 :is(button,select,textarea){min-height:44px;font:inherit;max-width:100%;white-space:normal}
.practice240 :focus-visible{outline:3px solid #d79438;outline-offset:2px}
.practice240 dialog{background:#15221f;color:#f2f5ef;border:1px solid #547267;border-radius:16px;width:min(94vw,980px);max-width:96vw;max-height:94dvh;padding:clamp(10px,2vw,22px);box-sizing:border-box;overscroll-behavior:contain}
.practice240 dialog::backdrop{background:#020908da}
.practice240 dialog :is(p,h3){color:inherit;margin:.5em 0;line-height:1.45}
.practice240 dialog :is(button,select,textarea){background:#293d37;color:#fafafa;border:1px solid #57756a;border-radius:8px;padding:8px 12px;cursor:pointer}
.practice240 dialog button[aria-pressed=true],.practice240 .primary{background:#b9e2b3;color:#10231a;font-weight:700}
.practice240 textarea{display:block;width:100%;box-sizing:border-box}
.practice240 .columns{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px}
.practice240 .squares{display:grid;grid-template-columns:repeat(8,1fr);width:min(100%,64dvh);margin:auto;aspect-ratio:1}
.practice240 button.cell{position:relative;min-width:0;min-height:0;width:100%;aspect-ratio:1;border:0;border-radius:0;padding:0;background:#eedfc2;display:grid;place-items:center;touch-action:manipulation}
.practice240 button.dark{background:#689182}
.practice240 .cell>*{position:absolute;width:94%;height:94%;pointer-events:none}
.practice240 .cell.selected{background:#f5c45f}
.practice240 .cell.target:after{content:"";position:absolute;width:28%;height:28%;border-radius:50%;background:#072c2488;outline:2px solid #fff9}
.practice240 .cell:focus-visible{outline-offset:-3px;outline-color:#0d4bca}
@media(max-width:740px){.practice240 .columns{display:block}.practice240 dialog{width:96vw;padding:10px}.practice240 .squares{width:min(100%,54dvh)}}
`);
  put(root,"strong",savedOnly?"From your game reviews":"Decision practice · "+(side==="w"?"White":"Black"));
  const actions=put(root,"div","","actions");
  if(!savedOnly&&!temporary){
    const lines=ranked.filter(r=>r.needsReview&&r.refutation&&r.played!==r.bestU);
    if(lines.length){
      const message=put(root,"p","Switchback · Find the opponent’s reply, then rewind to improve your move.");
      message.role="status";
      const launch=button(actions,"Switchback",async()=>{
        if(window.inMatch)return;
        launch.disabled=true;
        try{
          const {openDrill}=await import("./quick/drills338.js");
          if(!launch.isConnected||!launch.getClientRects().length||window.inMatch)return;
          launch.disabled=false;
          launch.focus({preventScroll:true});
          if(!openDrill(Chess,lines))message.textContent="No matching line. Try another review.";
        }catch{message.textContent="Switchback could not load. Check your connection and retry."}
        finally{launch.disabled=false;}
      });
    }
  }
  if(!savedOnly&&key){
    const result=put(root,"p","");
    result.setAttribute("role","status");
    button(actions,"Build practice set",async()=>{
      if(window.inMatch)return;
      try{
        const {prepare}=await import("./practice243.js");
        prepare(result,rows,side,depth);
      }catch{result.textContent="Practice could not load. Try again."}
    });
    result.textContent="Create up to five puzzles for this side from Stockfish analysis. Saved in My coach and synced when connected.";
  }
  const stats=put(root,"div");
  function update(){
    const sample=history.filter(x=>x.tested);
    stats.textContent=(sample.length?"First attempts including the top move · "+sample.filter(x=>x.match).length+"/"+sample.length:"First attempts · Insufficient data")+
      " · "+history.filter(x=>x.due<=Date.now()).length+" due · "+(key?"This device":"Session only");
    const replies=sample.filter(x=>x.predicted!=null);
    put(stats,"p","Predicted the engine reply · "+(replies.length?replies.filter(x=>x.predicted).length+"/"+replies.length:"Insufficient data")+
      " · Passed a scheduled retry with the top move · "+sample.filter(x=>x.stage>0).length+" positions");
    const counts={};
    for(const x of history)if(x.cause!=="Plan worked")counts[x.cause]=(counts[x.cause]||0)+1;
    const theme=Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0];
    if(theme)put(stats,"p","Practice focus · "+theme+" ("+counts[theme]+" positions). "+exercises[theme]);
  }
  update();
  const dlg=put(root,"dialog");
  dlg.setAttribute("aria-label","Decision practice");
  dlg.onkeydown=e=>e.stopPropagation();
  function start(queue,master=false,retry=false){
    if(window.inMatch)return;
    let index=0;
    dlg.showModal();
    function open(){
      dlg.replaceChildren();
      dlg.scrollTop=0;
      const r=queue[index],g=new Chess(r.fen),color=g.turn();
      const {source,index:band}=profile(academy,retry?null:elo,root.dataset.band||"");
      const top=put(dlg,"div","","actions");
      button(top,"Close",()=>dlg.close());
      put(top,"strong",(index+1)+" / "+queue.length+" · Move "+parseInt(r.number)+" · "+(color==="w"?"White":"Black")+" to play");
      const columns=put(dlg,"div","","columns");
      const left=put(columns,"div"),right=put(columns,"div");
      const board=put(left,"div","","squares");
      const feedback=put(left,"div");
      feedback.setAttribute("role","status");
      const branches=[[]],notes=[""];
      let active=0,selected="",revealed=false;
      function draw(){
        board.replaceChildren();
        const order="abcdefgh".split("");
        if(color==="b")order.reverse();
        const legal=g.moves({verbose:true}),last=g.history({verbose:true}).at(-1);
        for(let y=0;y<8;y++)order.forEach((file,x)=>{
          const sq=file+(color==="w"?8-y:y+1),p=g.get(sq);
          const b=button(board,"",()=>{
            if(revealed||window.inMatch)return;
            const options=legal.filter(m=>m.from===selected&&m.to===sq);
            if(options.length>1){
              feedback.replaceChildren();
              options.forEach(m=>button(feedback,m.san,()=>play(m)));
              return;
            }
            if(options.length)return play(options[0]);
            selected=p?.color===g.turn()&&selected!==sq?sq:"";
            feedback.textContent=selected?"Move from "+sq:"Select a piece to move.";
            draw();
            board.querySelector('[data-sq="'+sq+'"]').focus({preventScroll:true});
          });
          b.dataset.sq=sq;b.dataset.square=sq;
          b.className="cell"+(last?.from===sq||last?.to===sq?" last":"")+((x+y)%2?" dark":"")+(sq===selected?" selected":"")+
            (legal.some(m=>m.from===selected&&m.to===sq)?" target":"");
          b.setAttribute("aria-label",sq+(p?" "+(p.color==="w"?"white ":"black ")+
            ({k:"king",q:"queen",r:"rook",b:"bishop",n:"knight",p:"pawn"})[p.type]:" empty"));
          if(p)b.append(window.academyPiece("kqrbnp".indexOf(p.type)+(p.color==="w"?0:6)));
        });
      }
      function play(m){
        const branch=branches[active];
        if(!branch.length&&branches.some(a=>a[0]===m.lan)){
          feedback.textContent="Already considered. Try another first move.";return;
        }
        if(branch.length>=20){feedback.textContent="Compare your line or start another candidate.";return;}
        g.move(m.lan);
        branch.push(m.lan);
        render();
      }
      function render(){
        selected="";
        g.load(r.fen);
        branches[active].forEach(m=>g.move(m));
        draw();
        feedback.textContent=g.isGameOver()?"Line ends here.":(g.turn()==="w"?"White":"Black")+" to move"+(g.inCheck()?" · Check":"");
        right.replaceChildren();
        put(right,"strong",source+" · "+(master?"Master analysis":"Decision practice"));
        const rating=Number(source.split(" ").at(-1));
        const target=rating<600?"1–2":rating<1000?"2–3":rating<1400?"3–5":rating<1800?"4–7":rating<2200?"6–10":"";
        put(right,"p",prompts[band]);
        if(Number.isFinite(rating)&&!root.dataset.band)put(right,"p",target?"Aim for "+target+" half-moves. Continue through forcing replies.":"Follow each branch to a stable position. Compare move orders and pawn breaks.");
        const tabs=put(right,"div","","actions");
        branches.forEach((a,i)=>{
          const b=button(tabs,"ABC"[i]+" · "+(a.length?compare(r,a).moves[0]:"Choose"),()=>{active=i;render();});
          b.setAttribute("aria-pressed",String(i===active));
        });
        if(branches.length<3&&branches.every(a=>a.length))
          button(tabs,"+ Candidate",()=>{active=branches.push([])-1;notes.push("");render();});
        const branch=branches[active];
        put(right,"p",branch.length?g.history().join(" "):"Select a piece and destination, then play the strongest reply for the other side.");
        const ops=put(right,"div","","actions");
        if(branch.length)button(ops,"Undo",()=>{branch.pop();render();});
        if(branches.length>1)button(ops,"Remove line",()=>{branches.splice(active,1);notes.splice(active,1);active=0;render();});
        const label=put(right,"label",master?"What changed? What did you fear? Explain your plan and evaluate the final position.":"What is their threat? What is your plan?");
        const note=put(label,"textarea");
        note.rows=master?4:2;
        note.value=notes[active];
        note.oninput=()=>notes[active]=note.value;
        if(master){
          put(right,"p","Who has the initiative? Which weak squares or pawn breaks matter after exchanges?");
          inspect(g.fen()).forEach(s=>put(right,"p",s));
        }
        const submit=button(right,"Compare with Stockfish",reveal);
        submit.className="primary";
        submit.disabled=!branches.some(a=>a.length);
      }
      function reveal(){
        if(window.inMatch)return;
        revealed=true;
        selected="";
        g.load(r.fen);
        draw();
        feedback.textContent="Starting position";
        right.replaceChildren();
        put(right,"h3",r.number+r.san+" · "+r.label);
        put(right,"p","Stockfish 19 · Depth "+(r.depth||depth)+" · White’s evaluation: "+r.beforeText+" → "+r.afterText);
        put(right,"p",r.reason+" "+(r.note||""));
        const entered=branches.filter(a=>a.length);
        const lines=entered.map(a=>compare(r,a));
        lines.forEach((c,i)=>{
          put(right,"strong","Your line · "+c.moves.join(" "));
          const note=notes[branches.indexOf(entered[i])];
          if(note)put(right,"p",note);
          put(right,"p",c.line?(c.top?"Top choice":"Analyzed alternative")+" · "+c.line.join(" ")+
            (c.divergence>=0?" · First difference: "+c.moves[c.divergence]+" instead of "+c.line[c.divergence]+".":""):
            "Legal move outside the displayed engine lines. No score assigned.");
        });
        put(right,"strong","Engine continuation · "+r.line.join(" "));
        for(const line of (r.candidates||[]).slice(1,3))put(right,"p",line);
        if(r.reply)put(right,"p","Actual reply to "+r.san+" · "+r.reply);
        if(r.refutation)put(right,"p","Engine reply to "+r.san+" · "+compare(r,[r.played]).line[1]);
        const replay=put(left,"div","","actions");
        function preview(name,moves){
          let step=0;
          const b=button(replay,name,()=>{
            step=(step+1)%(moves.length+1);
            g.load(r.fen);
            moves.slice(0,step).forEach(m=>g.move(m));
            draw();
            feedback.textContent=name+" · "+(g.history().join(" ")||"Start");
            b.textContent=name+" "+step+"/"+moves.length;
          });
        }
        preview("Engine",r.line);
        lines.forEach((c,i)=>preview("ABC"[i],c.moves));
        put(right,"p",["Which piece needed protection?","Which threat changed your plan?","What candidate did you miss?","Where could the opponent improve?","Which reply changes your evaluation of the resulting position?"][band]);
        put(right,"strong","What explains your decision?");
        const causes=put(right,"div","","actions");
        const save=put(right,"div");
        const match=lines.some(c=>c.top);
        Object.entries(exercises).forEach(([cause,exercise])=>button(causes,cause,()=>{
          save.replaceChildren();
          put(save,"p",exercise);
          const train=button(save,"Save for practice",()=>{
            if(key)try{
              const latest=JSON.parse(localStorage.getItem(key)||"[]");
              if(Array.isArray(latest))history=latest.filter(x=>x?.row?.fen&&Object.hasOwn(exercises,x.cause));
            }catch{}
            const prev=history.find(x=>x.row.fen===r.fen);
            const when=schedule(prev,match&&cause==="Plan worked",Date.now());
            const tested=lines.find(c=>c.moves.length>1&&c.line?.length>1);
            const predicted=prev?prev.predicted:tested?tested.line[1]===tested.moves[1]:null;
            const entry={updated:Date.now(),predicted,row:{...r,depth:r.depth||depth},cause,...when,tested:true,match:prev?.match??match};
            history=[entry,...history.filter(x=>x!==prev)].slice(0,80);
            let stored=false;
            if(key){
              try{localStorage.setItem(key,JSON.stringify(history));stored=true;}catch{}
              window.dispatchEvent(new CustomEvent('archive246',{detail:{op:'drill',owner:window.academyLocalProfile,data:entry}}));
            }
            update();
            causes.replaceChildren();
            save.textContent=exercise+" "+(stored?"Saved on this device. Due "+new Date(when.due).toLocaleDateString():"Session only. Sign in and allow device storage to keep progress.");
          });
          train.className="primary";
        }));
        const nav=put(right,"div","","actions");
        if(!retry)button(nav,"Full report",()=>{dlg.close();show(r.i);});
        button(nav,index+1<queue.length?"Next position":"Finish",()=>{
          if(++index<queue.length)open();else dlg.close();
        });
        right.tabIndex=-1;
        right.focus({preventScroll:true});
        right.scrollIntoView({block:"nearest"});
      }
      render();
    }
    open();
  }
  if(savedOnly){
    button(actions,"Replay saved positions",()=>start(history.map(x=>x.row),true,true));
  }else{
  button(actions,"Quick review",()=>start(ranked.slice(0,1)));
  button(actions,"Guided review · "+Math.min(5,ranked.length),()=>start(ranked.slice(0,5)));
  button(actions,"Master analysis",()=>start(ranked,true));
  }
  if(due.length)button(actions,"Review due · "+due.length,()=>start(due.map(x=>x.row),true,true));
}
