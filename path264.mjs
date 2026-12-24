import {Chess} from './assets/chess.mjs';

// These samples calibrate practice only. No game, competitive score or puzzle
// attempt is submitted. Applying a suggestion requires an explicit choice.
export const probes264 = [
  {fen:'5k2/8/2q5/8/8/8/2R5/1K6 w - - 0 1',
   ask:'White to move. Which rook move wins the undefended queen?',
   moves:['Rxc6','Rc4'],choices:['Take the queen on c6','Stop on c4'],answer:0,
   why:'Rxc6 takes the queen. The black king on f8 is too far away to recapture.'},
  {fen:'6k1/p4ppp/8/8/8/8/4R3/6K1 b - - 0 1',
   ask:'Black to move. Which pawn move prevents immediate checkmate?',
   moves:['a6','h6'],choices:['Move the a-pawn to a6','Move the h-pawn to h6'],answer:1,
   why:'After …a6, Re8 is mate. The move …h6 opens h7 so the king can escape.'},
  {fen:'8/5P1k/5K2/8/8/8/8/8 w - - 0 1',
   ask:'White to move. Which promotion wins without stalemating Black?',
   moves:['f8=Q','f8=R'],choices:['Promote to a queen','Promote to a rook'],answer:1,
   why:'The rook leaves h6 open. A queen also controls h6, so Black would have no legal move and draw.'}
];
const levels = [[0,'Automatic'],[400,'First moves'],[800,'Foundations'],[1200,'Tactics'],[1600,'Calculation']];
const allowed = value=>levels.some(([rating])=>rating===value);
export function suggestion264(answers){
  if(!Array.isArray(answers)||answers.length!==3||![0,1,2].every(i=>[0,1].includes(answers[i])))return 0;
  return levels[1+probes264.filter((p,i)=>p.answer===answers[i]).length][0];
}

const memory = new Map();
const owner = ()=>globalThis.window?.academyLocalProfile;
const key = who=>'gm84:'+who+':path264';
const member = who=>typeof who==='string' && who.length>0 && who!=='guest';
function read(who){
  if(!member(who))return null;
  if(memory.has(who))return memory.get(who);
  try{
    const value=JSON.parse(localStorage.getItem(key(who)));
    return value?.seen===true && allowed(value.level) ? value : null;
  }catch{return null}
}
export function studyRating264(fallback){
  return read(owner())?.level || fallback;
}
export function saveStudy264(who,level){
  if(!member(who)||who!==owner()||window.inMatch||!allowed(level))return 'blocked';
  const data={seen:true,level};
  try{
    localStorage.setItem(key(who),JSON.stringify(data));
    memory.delete(who);
    return 'saved';
  }catch{
    memory.set(who,data);
    return 'temporary';
  }
}

function node(parent,tag,copy,styles){
  const n=document.createElement(tag);
  if(copy!=null)n.textContent=copy;
  if(styles)Object.assign(n.style,styles);
  parent.append(n);
  return n;
}
function diagram(root,game,flipped,move){
  root.replaceChildren();
  const map={k:'king',q:'queen',r:'rook',b:'bishop',n:'knight',p:'pawn'},pieces=[];
  const side=flipped?'Black':'White';
  for(let i=0;i<64;i++){
    const j=flipped?63-i:i;
    const sq='abcdefgh'[j%8]+(8-(j>>3)),p=game.get(sq);
    const dark=(i+(i>>3))%2;
    const cell=node(root,'div','',{position:'relative',aspectRatio:'1',overflow:'hidden',
      background:move&&(move.from===sq||move.to===sq)?'#f4d56a':dark?'#946547':'#f0dcb9'});
    if(p){
      pieces.push((p.color==='w'?'White ':'Black ')+map[p.type]+' '+sq);
      if(window.academyPiece){
        const svg=window.academyPiece('kqrbnp'.indexOf(p.type)+(p.color==='w'?0:6));
        Object.assign(svg.style,{position:'absolute',inset:'3%',width:'94%',height:'94%'});
        cell.append(svg);
      }else{
        node(cell,'div','♔♕♖♗♘♙♚♛♜♝♞♟'['kqrbnp'.indexOf(p.type)+(p.color==='w'?0:6)],{textAlign:'center',color:'#111'});
      }
    }
    const mark={position:'absolute',font:'700 10px/1 system-ui',color:dark?'white':'#342315'};
    if(i%8===0)node(cell,'div',sq[1],{...mark,top:'1px',left:'1px'});
    if(i>=56)node(cell,'div',sq[0],{...mark,bottom:'1px',right:'1px'});
  }
  root.setAttribute('role','img');
  root.setAttribute('aria-label',side+' at bottom. '+pieces.join(', '));
}

const mounts=new WeakMap();
export function mountPath(root){
  if(!root)return;
  const who=owner();
  if(!member(who)||window.inMatch){root.replaceChildren();mounts.delete(root);return}
  if(mounts.get(root)===who&&root.firstElementChild){
    root.firstElementChild.open=false;
    return;
  }
  mounts.set(root,who);
  root.replaceChildren();
  const valid=()=>root.isConnected&&owner()===who&&!window.inMatch&&mounts.get(root)===who;
  const el=id=>(globalThis.academyViews??document).getElementById(id);
  const details=node(root,'details');
  const summary=node(details,'summary','Choose a starting point',{cursor:'pointer',paddingBlock:'10px',minHeight:'44px'});
  const row=parent=>node(parent,'div','',{display:'flex',flexWrap:'wrap',gap:'8px',alignItems:'center',marginBlock:'8px'});
  const button=(parent,text,fn)=>{
    const b=node(parent,'button',text,{minHeight:'44px',height:'auto',maxWidth:'100%',whiteSpace:'normal',overflowWrap:'anywhere',margin:'0'});
    b.type='button'; b.onclick=()=>{if(valid())fn()};
    return b;
  };
  const previous=read(who), history=window.academyHome84?.history;
  let fresh=!previous && Array.isArray(history)&&!history.length;
  try{
    const h=JSON.parse(localStorage.getItem('gm84:'+who+':coach254'));
    if(h?.games?.length||h?.trials?.length||h?.weeks257?.length)fresh=false;
  }catch{fresh=false}
  details.open=fresh;
  if(!previous)saveStudy264(who,0);
  const actions=row(details);
  const leave=()=>{details.open=false};
  const go=id=>typeof page==='function'?page(id):window.page(id);
  button(actions,'Review my game',()=>{leave();go('importGame')});
  button(actions,'Learn the basics',()=>{leave();go('paths')});
  button(actions,'Practice a weakness',()=>{
    const start=el('start84');
    leave();
    if(start&&!start.disabled&&start.isConnected)start.click();
    else go('lab');
  });
  const line=row(details);
  const label=node(line,'label','Practice level ');
  const select=node(label,'select',null,{maxWidth:'100%',minHeight:'44px',fontSize:'16px'});
  for(const [n,name] of levels)node(select,'option',name).value=String(n);
  select.value=String(previous?.level||0);
  const title=()=>{summary.textContent=(fresh?'Choose a starting point':'Study preferences')+' · '+select.selectedOptions[0].textContent};
  title();
  const status=node(details,'p','Try three short questions or choose a level. This changes practice only. Your playing Elo stays the same.');
  status.setAttribute('role','status');
  const quiz=node(details,'div');
  const apply=n=>{
    const result=saveStudy264(who,n);
    if(result==='blocked')return;
    select.value=String(n);
    fresh=false;title();
    status.textContent=(result==='saved'?'Saved for this account on this device. ':'Storage unavailable. Applied for this visit. ')+
      'Started sets stay unchanged. Choose Automatic at any time to reset.';
    quiz.replaceChildren();
    window.dispatchEvent(new Event('studyLevel264'));
  };
  select.onchange=()=>{if(valid())apply(Number(select.value))};
  button(line,'Try 3 questions',()=>{
    const answers=[];
    function ask(i){
      quiz.replaceChildren();
      const probe=probes264[i],game=new Chess(probe.fen),flip=game.turn()==='b';
      const prompt=node(quiz,'h3',(i+1)+' of 3 · '+probe.ask);
      prompt.tabIndex=-1;
      const view=row(quiz);
      const field=node(view,'div',null,{display:'grid',width:'min(100%, 248px)',gridTemplateColumns:'repeat(8, minmax(0, 1fr))',direction:'ltr'});
      diagram(field,game,flip);
      const options=node(view,'div',null,{flex:'1 1 200px',minWidth:'0'});
      const buttons=row(options);
      const feedback=node(options,'p');
      feedback.setAttribute('role','status');
      probe.choices.forEach((choice,j)=>button(buttons,choice,()=>{
        if(answers.length!==i)return;
        answers.push(j);
        for(const b of buttons.children)b.disabled=true;
        diagram(field,game,flip,game.move(probe.moves[j]));
        feedback.textContent=(probe.answer===j?'Correct. ':'Try this idea. ')+probe.why;
        let next;
        if(i<2)next=button(options,'Next question',()=>ask(i+1));
        else {
          const level=suggestion264(answers),name=levels.find(([n])=>n===level)[1];
          node(options,'p','Suggested starting point · '+name+'. Three questions are only a starting estimate.');
          next=button(options,'Use '+name,()=>apply(level));
        }
        next.focus({preventScroll:true});
      }));
      button(quiz,'Keep my current level',()=>{quiz.replaceChildren();select.focus()});
      prompt.focus();
    }
    ask(0);
  });
  button(line,'Done',()=>{leave();summary.focus()});
}
