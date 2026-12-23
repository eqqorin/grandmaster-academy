// Deliberate practice: identify an imminent mate, then prevent every mate in one.
// All choices and feedback are derived from legal chess moves, not an engine guess.
import {legalPosition} from './engine140.js';

const cases=[
  {id:'early-black',moves:['e4','e5','Qh5','Nc6','Bc4']},
  {id:'early-white',moves:['e4','e5','Nc3','Qh4','Nf3','Bc5']},
  {id:'bishop-black',moves:['e4','e5','Bc4','Bc5','Qh5']},
  {id:'bishop-white',moves:['e4','e5','Nc3','Qh4','Bc4','Bc5']},
  {id:'back-rank-white',fen:'4r1k1/5ppp/8/8/8/8/5PPP/RN4K1 w - - 0 1'},
  {id:'back-rank-black',fen:'rn4k1/5ppp/8/8/8/8/5PPP/4R1K1 b - - 0 1'}
];
export const caseIds=Object.freeze(cases.map(c=>c.id));
const isMate=m=>m.san.endsWith('#');
const choices=g=>g.moves({verbose:true});
const label=m=>m.san.replace(/[+#]+$/,'');
const option=(m,correct,reply='')=>({move:m.lan,label:label(m),san:m.san,correct,reply});
function arrange(correct,wrong,index){
  if(!correct||wrong.length<2)throw Error('Decision case lacks verified choices.');
  const a=wrong.slice(0,2);a.splice(index%3,0,correct);return a;
}

export function prepareCase(id){
  const i=caseIds.indexOf(id);
  if(i<0)throw Error('Unknown decision case.');
  const c=cases[i];
  const game=legalPosition(c.fen||'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  for(const move of c.moves||[])game.move(move);
  if(game.inCheck()||game.isGameOver())throw Error('Decision case must start before a threat, not in check.');
  const fen=game.fen(),turn=game.turn(),parts=fen.split(' ');
  // A thought experiment, not a playable null move. En passant rights expire
  // when a move is skipped, and neither king is in check in this position.
  parts[1]=turn==='w'?'b':'w';parts[3]='-';
  const hypothetical=legalPosition(parts.join(' '));
  const possible=choices(hypothetical),mates=possible.filter(isMate);
  if(!mates.length)throw Error('No mate in one to identify.');
  const threats=arrange(option(mates[0],true),possible.filter(m=>!isMate(m)).map(m=>option(m,false)),i);
  let safe;const unsafe=[];
  for(const move of choices(game)){
    const after=legalPosition(fen);after.move(move.lan);
    const reply=choices(after).find(isMate);
    if(reply){if(unsafe.length<2)unsafe.push(option(move,false,reply.san));}
    else if(!safe)safe=option(move,true);
    if(safe&&unsafe.length===2)break;
  }
  return {id,fen,turn,hypothetical:parts.join(' '),mate:mates[0].san,threats,defenses:arrange(safe,unsafe,i+1)};
}

const key=(id,stage)=>id+':'+stage;
export function firstAnswer(records,id,stage,correct){
  if(!caseIds.includes(id)||!['threat','defense'].includes(stage))throw Error('Unknown decision.');
  const k=key(id,stage);
  if(Object.hasOwn(records,k))return records;
  return {...records,[k]:correct?1:0};
}
export function nextCase(records,visited=[]){
  return caseIds.find(id=>!visited.includes(id)&&!['threat','defense'].every(s=>Object.hasOwn(records,key(id,s))))
    ||caseIds.find(id=>!visited.includes(id))||caseIds[0];
}
export function score(records){
  const marks=caseIds.flatMap(id=>['threat','defense'].map(s=>records[key(id,s)])).filter(v=>v===0||v===1);
  return {correct:marks.filter(Boolean).length,attempts:marks.length,total:caseIds.length*2};
}

const add=(p,tag,t='',cls='')=>{const n=document.createElement(tag);n.textContent=t;if(cls)n.className=cls;p.append(n);return n};
const button=(p,t,fn,cls='')=>{const b=add(p,'button',t,cls);b.type='button';b.onclick=fn;return b};
const names={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
function drawBoard(host,caseData){
  const g=legalPosition(caseData.fen),board=add(host,'div','','engineBoard144'),pieces=g.board().flat().filter(Boolean);
  const describe=color=>(color==='w'?'White: ':'Black: ')+pieces.filter(p=>p.color===color).map(p=>names[p.type]+' '+p.square).join(', ');
  const turn=(caseData.turn==='w'?'White':'Black')+' to move';
  board.setAttribute('role','img');board.setAttribute('aria-label',[turn,describe('w'),describe('b')].join('. '));
  const squares=Array.from({length:64},(_,i)=>'abcdefgh'[i%8]+(8-Math.floor(i/8)));
  if(caseData.turn==='b')squares.reverse();
  for(const [i,s] of squares.entries()){
    const piece=g.get(s),cell=add(board,'div','','engineSquare144 '+((s.charCodeAt(0)+Number(s[1]))%2?'light':'dark'));
    cell.dataset.square=s;cell.setAttribute('aria-hidden','true');
    if(piece){
      const pick='kqrbnp'.indexOf(piece.type)+(piece.color==='b'?6:0);
      if(window.academyPiece)cell.append(window.academyPiece(pick));
      else cell.textContent='♔♕♖♗♘♙♚♛♜♝♞♟'[pick];
    }
    if(i%8===0)add(cell,'small',s[1],'rank144');if(i>=56)add(cell,'small',s[0],'file144');
  }
  const detail=add(host,'details');add(detail,'summary','Board in text');add(detail,'p',describe('w'));add(detail,'p',describe('b'));
}

export function mountDecisionLab(host,{allowed,read,write,blocked}){
  let closed=false,busy=false,records=read(),visited=[],caseData,stage,feedback='';
  const section=add(host,'section','','decision194');
  const heading=add(section,'p','Spot the threat before choosing your defense.');
  const total=add(section,'p','','decisionScore194');total.setAttribute('role','status');
  const grid=add(section,'div','','engineGrid144'),left=add(grid,'div'),right=add(grid,'div');
  const prompt=add(right,'h3'),hint=add(right,'p'),choiceGroup=add(right,'div','','decisionChoices194');
  const result=add(right,'p','','engineStatus144');result.setAttribute('role','status');
  const advance=add(right,'div','','row140');
  const updateScore=()=>{const s=score(records);total.textContent='First attempts: '+s.correct+' correct / '+s.attempts+' answered · '+s.total+' decisions';};
  function start(){
    if(visited.length===caseIds.length)visited=[];
    caseData=prepareCase(nextCase(records,visited));visited.push(caseData.id);
    stage='threat';feedback='';left.replaceChildren();drawBoard(left,caseData);render();
  }
  function render(){
    const turn=caseData.turn==='w'?'White':'Black',enemy=caseData.turn==='w'?'Black':'White';
    prompt.textContent=stage==='threat'?'1. Identify the threat':'2. Prevent the mate';
    hint.textContent=stage==='threat'?turn+' to move. Imagine passing: which '+enemy+' move would be checkmate?':turn+' to move. Which legal move prevents every immediate checkmate?';
    choiceGroup.replaceChildren();advance.replaceChildren();
    result.textContent=feedback;updateScore();
    for(const o of stage==='threat'?caseData.threats:caseData.defenses){
      const b=button(choiceGroup,o.label,()=>answer(o));b.dataset.decisionChoice=o.move;b.disabled=!!feedback||busy;
    }
    if(feedback)button(advance,stage==='threat'?'Continue to defense':'Next position',()=>{
      if(stage==='threat'){stage='defense';feedback='';render();}else start();
    },'primary');
  }
  async function answer(o){
    if(closed||busy||feedback)return;
    busy=true;render();
    try{
      if(!await allowed()||closed){if(!closed)blocked();return;}
      // Refresh the profile-scoped record before the first write. A concurrent
      // result on the same decision is rejected by the storage layer.
      records=read();const next=firstAnswer(records,caseData.id,stage,o.correct);
      let saved=true;
      if(next!==records){try{records=write(next)}catch{saved=false;records=read()}}
      feedback=(o.correct?'Correct. ':'Not quite. ')+(stage==='threat'?'The verified mating threat is '+caseData.mate+'.':o.correct?'This move leaves no legal opponent mate in one.':'The opponent can reply '+o.reply+'.');
      if(!saved)feedback+=' Result not saved; reopen to retry.';
    }catch{feedback='Unable to check training access. Reopen Decision Lab.'}
    finally{busy=false;if(!closed)render();}
  }
  start();
  return ()=>{closed=true;section.remove()};
}
