// These are fixed diagrams from a reviewed miniature. No game state, engine,
// member data, move submission or account storage is needed for the preview.
(() => {
  const el=id=>document.getElementById(id);
  const root=el("landing86");
  const params=new URLSearchParams(location.search);
  const guest=window.academyLocalProfile==="guest";
  const onlyMarketing=[...params.keys()].every(key=>/^(utm_|gclid$|fbclid$|msclkid$)/.test(key));
  if(!guest || location.hash || !onlyMarketing){
    root.remove();
    if(!guest || location.hash || !/^\?(account|join)=1$/.test(location.search))return;
    el("back86").hidden=false;
    el("back86").onclick=()=>location.assign(location.pathname);
    if(params.get("join")!=="1")return;
    // Keep the same Auth handlers and server checks for both entry points.
    const form=el("loginForm"), signIn=el("passwordLogin"), join=el("registerPlayer");
    document.querySelector("#account .guest77").textContent="Create your free account to play and train.";
    signIn.hidden=true;
    signIn.type="button";
    join.type="submit";
    join.classList.add("primary");
    el("playerPassword").autocomplete="new-password";
    el("playerPassword").minLength=12;
    el("registration81").textContent="Use at least 12 characters and confirm your email.";
    const switcher=document.createElement("button");
    switcher.type="button";
    switcher.textContent="Already a member? Sign in";
    switcher.onclick=()=>location.assign("?account=1");
    form.after(switcher);
    form.addEventListener("submit",event=>{
      event.preventDefault();
      event.stopImmediatePropagation();
      if(!join.hidden)join.click();
    },true);
    return;
  }
  const diagrams=[
    "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR",
    "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR",
    "r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR",
    "r1b1kbnr/ppppqppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR",
    "r1b1kbnr/ppppqppp/8/n3p2Q/2B1P3/2P5/PP1P1PPP/RNB1K1NR"
  ];
  // Black is at the bottom, as in the corresponding member review.
  const file="hgfedcba";
  function diagram(id,n,move,caption,lines,mark=""){
    const board=el(id);
    const pieces=diagrams[n].replaceAll("/","").replace(/\d/g,d=>".".repeat(+d)).split("").reverse();
    board.setAttribute("aria-label",caption);
    board.replaceChildren();
    pieces.forEach((p,i)=>{
      const x=i%8,y=Math.floor(i/8);
      const square=file[x]+(y+1);
      const cell=document.createElement("div");
      if((x+y)%2)cell.className="dark86";
      if(move.includes(square))cell.classList.add("last86");
      if(mark&&move.slice(2)===square)cell.dataset.note=mark;
      if(p!==".")cell.append(window.academyPiece("KQRBNPkqrbnp".indexOf(p)));
      if(x===0 || y===7){
        const coords=document.createElement("span");
        if(x===0)coords.dataset.rank=y+1;
        if(y===7)coords.dataset.file=file[x];
        cell.append(coords);
      }
      board.append(cell);
    });
    const ns="http://www.w3.org/2000/svg";
    const overlay=document.createElementNS(ns,"svg");
    overlay.setAttribute("viewBox","0 0 800 800");
    overlay.setAttribute("aria-hidden","true");
    for(const [from,to,color] of lines){
      const x=file.indexOf(from[0])*100+50, y=from[1]*100-50;
      const dx=(file.indexOf(to[0])-file.indexOf(from[0]))*100, dy=(to[1]-from[1])*100;
      const arrow=document.createElementNS(ns,"path");
      const len=Math.hypot(dx,dy)-12;
      arrow.setAttribute("transform","translate("+x+" "+y+") rotate("+Math.atan2(dy,dx)*180/Math.PI+")");
      arrow.setAttribute("d","M23 -7 H"+(len-37)+" V-21 L"+len+" 0 l-37 21 V7 H23 Z");
      arrow.setAttribute("fill",color);
      overlay.append(arrow);
    }
    board.append(overlay);
  }
  const danger="#ef534c",defense="#3ea381";
  const threat=[["h5","f7",danger],["c4","f7",danger]];
  const review=[
    ["f1c4","3. Bc4","White’s bishop and queen both target f7.",threat],
    ["g8f6","Blunder","The knight attacks the queen but allows mate in one.",threat.slice(0,1),"??"],
    ["h5f7","Checkmate","The bishop guards the queen on f7. Black has no escape.",[["c4","f7",danger]],"#"]
  ];
  let current=1;
  function select(n){
    if(!review[n])return;
    current=n;
    const [move,name,reason,lines,mark]=review[n];
    diagram("review86",n,move,name+". "+reason,lines,mark);
    const label=document.createElement("strong");
    label.textContent=name;
    el("analysis86").replaceChildren(label,document.createTextNode(reason));
    el("analysis86").dataset.frame=n;
    root.querySelectorAll("[data-ply86]").forEach((btn,i)=>btn.setAttribute("aria-pressed",String(i===n)));
    el("prev86").disabled=n===0;
    el("next86").disabled=n===review.length-1;
  }
  el("prev86").onclick=()=>select(current-1);
  el("next86").onclick=()=>select(current+1);
  root.querySelectorAll("[data-ply86]").forEach((btn,i)=>btn.onclick=()=>select(i));
  root.querySelector(".scrub86").onkeydown=event=>{
    const delta={ArrowLeft:-1,ArrowRight:1}[event.key];
    if(!delta)return;
    event.preventDefault();
    select(current+delta);
    root.querySelector('[data-ply86="'+current+'"]').focus({preventScroll:true});
  };
  const lesson=[
    [0,"f1c4",threat,"Two attackers, one defender.",
      "Go back one move. White’s queen and bishop both aim at f7. Only your king protects it. Before attacking the queen, look for White’s strongest check.",
      "Show the defense"],
    [3,"d8e7",[["e7","f7",defense]],"3… Qe7 protects f7.",
      "Your queen now guards the pawn. If White takes it with check, your queen can capture back. You’ve stopped the immediate mate.",
      "Follow the line"],
    [4,"c6a5",[["a5","c4",defense]],"4. c3 Na5 attacks the bishop.",
      "In this sample line, White prepares to push the d-pawn. Your knight can chase the bishop away from the diagonal. The game goes on.",
      "Replay the example"]
  ];
  function teach(n){
    const [position,move,lines,title,detail,action]=lesson[n];
    diagram("retry86",position,move,title+" "+detail,lines);
    const heading=document.createElement("strong"),copy=document.createElement("p");
    heading.textContent=title;
    copy.textContent=detail;
    el("tip86").replaceChildren(heading,copy);
    el("advance86").textContent=action+" →";
    el("advance86").onclick=()=>teach((n+1)%lesson.length);
    root.querySelectorAll("[data-step86]").forEach((btn,i)=>btn.setAttribute("aria-pressed",String(n===i)));
  }
  root.querySelectorAll("[data-step86]").forEach((btn,i)=>btn.onclick=()=>teach(i));
  root.querySelectorAll("[data-visit]").forEach(btn=>btn.onclick=()=>{
    const section=el(btn.dataset.visit);
    section.focus({preventScroll:true});
    section.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"start"});
  });
  root.querySelectorAll("[data-auth]").forEach(btn=>btn.onclick=()=>location.assign(btn.dataset.auth==="join"?"?join=1":"?account=1"));
  const dialog=el("shot86");
  root.querySelectorAll("[data-shot86]").forEach(btn=>btn.onclick=()=>{
    const image=btn.querySelector("img");
    el("shotName86").textContent=btn.querySelector("span").textContent;
    dialog.querySelector("img").src=image.src;
    dialog.querySelector("img").alt=image.alt;
    dialog.showModal();
  });
  const zoom=el("zoom86"),pan=el("pan86");
  function resize(enlarge){
    pan.classList.toggle("enlarge86",enlarge);
    zoom.textContent=enlarge?"Fit image":"Zoom in";
    pan.scrollTo(0,0);
  }
  zoom.onclick=()=>resize(!pan.classList.contains("enlarge86"));
  dialog.onclose=()=>resize(false);
  el("close86").onclick=()=>dialog.close();
  dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
  root.querySelectorAll("[data-crest]").forEach(crest=>crest.append(window.academyPiece(+crest.dataset.crest)));
  el("knight86").append(window.academyPiece(4));
  select(1);
  teach(0);
  root.hidden=false;
  document.body.classList.add("visit86");
})();
