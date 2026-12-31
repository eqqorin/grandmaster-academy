import {Chess} from './assets/chess.mjs';
import {legalPosition} from './engine140.js';
import {searchLines,submitEvaluation} from './src/engine/engineAdapter.js';
import {scoreLabel} from './src/engine/variations.js';

const add=(p,tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;p.append(n);return n};
const button=(p,t,fn,cls='')=>{const b=add(p,'button',t,cls);b.type='button';b.onclick=fn;return b};
function select(p,label,options,value){
  const l=add(p,'label',label,'analysisSetting144'),s=add(l,'select');
  s.setAttribute('aria-label',label);
  for(const [v,t] of options)s.add(new Option(t,v));
  s.value=String(value);return s;
}
const names={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
// Reconstruct move numbers and verbal descriptions from legal moves, not
// from an assumed starting turn or an engine's unverified prose.
export function variationSteps(fen,pv){
  const g=legalPosition(fen),out=[];
  for(const uci of pv){
    const before=g.fen(),number=Number(before.split(' ')[5]),m=g.move(uci);
    const label=number+(m.color==='w'?'. ':'... ')+m.san;
    const piece=(m.color==='w'?'White ':'Black ')+names[m.piece];
    const castle=m.san.startsWith('O-O');
    let description=castle?piece+' castles '+(m.san.startsWith('O-O-O')?'queenside':'kingside'):
      piece+' '+m.from+' to '+m.to+(m.captured?', captures '+names[m.captured]:'')+(m.promotion?', promotes to '+names[m.promotion]:'');
    if(g.isCheckmate())description+=', checkmate';
    else if(g.inCheck())description+=', check';
    out.push({label,description,before,fen:g.fen(),san:m.san});
  }
  return out;
}
// Compare only like-depth root scores. A mate result is not a centipawn
// number and must never be displayed as a fabricated numeric deficit.
export function comparisonLabel(best,line){
  if(!best||!line)return '';
  if(best.rank===line.rank)return 'Top engine line';
  if(best.kind==='cp'&&line.kind==='cp'){
    const delta=best.value-line.value;
    return delta>0?(delta/100).toFixed(2)+' pawn evaluation gap from top line':
      delta===0?'Same evaluation as top line':'Higher score at this depth; verify with a deeper search';
  }
  if(best.kind==='mate'&&line.kind==='mate'){
    if(Math.sign(best.value)!==Math.sign(line.value))return 'Different mate outcome from top line';
    const difference=Math.abs(line.value)-Math.abs(best.value);
    return difference===0?'Same mate distance as top line':Math.abs(difference)+' move difference in mate distance';
  }
  return 'Different score type from top line; compare the actual continuations';
}
export function mountAnalysis(host,{fen,title='Position',allowed,onSave,onCoach,onAnalyze,contribute,search=searchLines}){
  const original=legalPosition(fen),canonical=original.fen(),side=original.turn();
  const section=add(host,'section','','enginePanel144');
  add(section,'p','Compare legal Stockfish variations on your device. Evaluation is from the side to move: '+(side==='w'?'White':'Black')+'.');
  const controls=add(section,'div','','row140'),model=select(controls,'Engine',[['lite','Stockfish 19 Lite'],['full','Stockfish 19 Full']], 'lite');
  const count=select(controls,'Variations',[[1,'1'],[3,'3'],[5,'5'],[10,'10']],3);
  const depth=select(controls,'Search depth',[[8,'8 · Quick'],[12,'12 · Balanced'],[16,'16 · Deep'],[18,'18 · Extended']],12);
  const cost=add(section,'small','Lite uses the smaller bundled network.');
  model.onchange=()=>cost.textContent=model.value==='full'?'Full may download about 99 MB and use more memory. Choose Lite for slower devices.':'Lite uses the smaller bundled network.';
  let share,receipt;
  if(contribute){
    const label=add(section,'label','','contribute144');
    share=add(label,'input');share.type='checkbox';share.checked=false;
    add(label,'span','Share this position and the top Stockfish line with GM Academy for engine training.');
    receipt=add(section,'small');receipt.setAttribute('role','status');
  }
  const actions=add(section,'div','','row140');
  const go=button(actions,'Start analysis',start,'primary'),stop=button(actions,'Stop analysis',()=>controller?.abort());
  stop.disabled=true;
  const status=add(section,'p','','engineStatus144');status.setAttribute('role','status');
  const grid=add(section,'div','','engineGrid144'),left=add(grid,'div'),right=add(grid,'div');
  const board=add(left,'div','','engineBoard144');board.setAttribute('role','img');
  const nav=add(left,'div','','row140');
  const prev=button(nav,'← Previous',()=>step(-1)),next=button(nav,'Next →',()=>step(1));
  const flip=button(nav,'Flip board',()=>{flipped=!flipped;draw()});
  const boardStatus=add(left,'small');boardStatus.setAttribute('role','status');
  const jump=select(add(left,'div','','row140'),'Go to move',[[0,'Starting position']],0);
  jump.disabled=true;
  jump.onchange=()=>{ply=Number(jump.value);draw();if(tools&&result?.lines.length)renderTools()};
  const position=add(left,'details','','position151');add(position,'summary','Read board position');
  const white=add(position,'p'),black=add(position,'p');
  let result=null,chosen=0,ply=0,flipped=side==='b',closed=false,controller=null,run=0,steps=[],lineButtons=[],tools;
  function choices(){
    steps=result?.lines[chosen]?variationSteps(canonical,result.lines[chosen].pv):[];
    jump.replaceChildren();
    jump.add(new Option('Starting position','0'));
    steps.forEach((s,i)=>jump.add(new Option(s.label+' · '+s.description,String(i+1))));
    jump.disabled=!steps.length;
    jump.value=String(ply);
  }
  function draw(){
    const g=new Chess(steps[ply-1]?.fen||canonical),line=result?.lines[chosen];
    board.replaceChildren();
    for(let i=0;i<64;i++){
      const j=flipped?63-i:i,s='abcdefgh'[j%8]+(8-(j>>3)),piece=g.get(s);
      const cell=add(board,'div','','engineSquare144 '+((j%8+(j>>3))%2?'dark':'light'));
      const label=s+(piece?' '+(piece.color==='w'?'White ':'Black ')+names[piece.type]:' empty');
      cell.setAttribute('aria-label',label);
      if(piece){
        const pick='kqrbnp'.indexOf(piece.type)+(piece.color==='b'?6:0);
        if(window.academyPiece)cell.append(window.academyPiece(pick));
        else cell.textContent='♔♕♖♗♘♙♚♛♜♝♞♟'[pick];
      }
      if(i%8===0)add(cell,'small',s[1],'rank144');if(i>=56)add(cell,'small',s[0],'file144');
      const m=line?.pv[ply-1];if(m&&(s===m.slice(0,2)||s===m.slice(2,4)))cell.classList.add('last144');
    }
    const pieces=g.board().flat().filter(Boolean);
    const describe=color=>(color==='w'?'White: ':'Black: ')+pieces.filter(p=>p.color===color).map(p=>names[p.type]+' '+p.square).join(', ');
    const turn=g.isCheckmate()?'Checkmate':g.isStalemate()?'Stalemate':(g.turn()==='w'?'White':'Black')+' to move'+(g.inCheck()?' · Check':'');
    white.textContent=describe('w');black.textContent=describe('b');
    board.setAttribute('aria-label',turn+'. '+white.textContent+'. '+black.textContent);
    prev.disabled=!ply;next.disabled=!line||ply>=line.pv.length;jump.value=String(ply);
    boardStatus.textContent=(line?'Variation '+(chosen+1)+' · '+ply+' / '+line.pv.length+' half-moves':'Starting position')+
      (ply?' · '+steps[ply-1].label+' · '+steps[ply-1].description:'')+' · '+turn;
  }
  function step(delta){ply=Math.max(0,Math.min(result?.lines[chosen]?.pv.length||0,ply+delta));draw();if(tools&&result?.lines.length)renderTools()}
  function render(){
    right.replaceChildren();lineButtons=[];choices();draw();
    if(!result?.lines.length)return;
    add(right,'strong','Verified variations · depth '+result.depth);
    for(const [i,line] of result.lines.entries()){
      const card=add(right,'article','','engineVariation144');
      const open=button(card,(i+1)+'. '+line.san[0]+' · '+scoreLabel(line,side),()=>{
        chosen=i;ply=0;choices();draw();
        for(const [j,b] of lineButtons.entries())b.setAttribute('aria-pressed',String(j===chosen));
        renderTools();
      });
      lineButtons.push(open);open.setAttribute('aria-pressed',String(i===chosen));
      add(card,'small',comparisonLabel(result.lines[0],line));
      add(card,'p',variationSteps(canonical,line.pv).map(s=>s.label).join(' '));
    }
    tools=add(right,'div','','row140');renderTools();
  }
  function renderTools(){
    tools.replaceChildren();
    const snapshot=result,line=snapshot.lines[chosen];
    if(onSave)button(tools,'Save variation',async()=>{
      if(closed||!await allowed()||closed||result!==snapshot)return;
      onSave({title:'Engine line · '+line.san[0],fen:canonical,line:line.pv,
        note:'Stockfish 19 '+snapshot.engine+' · depth '+snapshot.depth+' · '+scoreLabel(line,side)+' from the '+(side==='w'?'White':'Black')+' perspective.'});
    },'primary');
    if(onAnalyze&&ply>0){
      const selected=steps[ply-1],selectedPly=ply;
      button(tools,'Analyze from this position',async()=>{
        if(closed||!selected||!await allowed()||closed||result!==snapshot||ply!==selectedPly||steps[ply-1]!==selected)return;
        onAnalyze({fen:selected.fen,title:title+' · after '+selected.label});
      });
    }
    if(onCoach)button(tools,'Ask coach about this move',async()=>{
      const selected=steps[Math.max(0,ply-1)];
      if(closed||!selected||!await allowed()||closed||result!==snapshot)return;
      onCoach({fen:selected.before,played:selected.san,title:title+' · '+selected.label});
    });
  }
  function busy(value){model.disabled=count.disabled=depth.disabled=go.disabled=value;stop.disabled=!value}
  async function sendContribution(data,job){
    receipt.textContent='Sending position…';
    const saved=await submitEvaluation(data,contribute);
    if(!closed&&job===run)receipt.textContent=saved?'Position shared for training.':'Could not confirm upload. Your analysis is still available.';
  }
  async function start(){
    const job=++run;controller?.abort();controller=new AbortController();const signal=controller.signal;
    const optedIn=share?.checked;
    if(share){share.disabled=true;receipt.textContent=''}
    result=null;chosen=ply=0;render();busy(true);status.textContent='Checking whether analysis is available…';
    try{
      if(!await allowed())throw Error('Finish online games to use analysis.');
      if(closed||signal.aborted||job!==run)return;
      status.textContent='Starting Stockfish '+(model.value==='full'?'Full':'Lite')+'…';
      const data=await search(canonical,{depth:Number(depth.value),count:Number(count.value),full:model.value==='full',signal,
        onProgress:(d,target)=>{if(!closed&&job===run&&!signal.aborted&&!window.inMatch)status.textContent='Searching · depth '+d+' / '+target}});
      if(closed||signal.aborted||job!==run)return;
      if(!await allowed())throw Error('Finish online games to use analysis.');
      if(closed||signal.aborted||job!==run)return;
      result=data;status.textContent=data.terminal||('Stockfish 19 '+data.engine+' · '+data.lines.length+' legal variations · depth '+data.depth+'/'+data.requestedDepth+(data.timedOut?' · time limit reached':data.complete?'':' · search ended before requested depth'));
      render();
      if(optedIn&&data.complete&&!data.timedOut&&data.lines.length&&!window.inMatch&&!document.hidden){
        void sendContribution(data,job);
      }
    }catch(e){if(!closed&&job===run)status.textContent=e.name==='AbortError'?'Analysis stopped.':e.message||'Analysis unavailable.'}
    finally{if(!closed&&job===run){if(signal.aborted)status.textContent='Analysis stopped.';if(share)share.disabled=false;busy(false)}}
  }
  draw();
  return ()=>{closed=true;run++;controller?.abort()};
}

