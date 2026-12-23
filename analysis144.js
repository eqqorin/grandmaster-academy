import {Chess} from './assets/chess.mjs';
import {legalPosition} from './engine140.js';
import {searchLines,scoreLabel} from './multi-engine144.js';

const add=(p,tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;p.append(n);return n};
const button=(p,t,fn,cls='')=>{const b=add(p,'button',t,cls);b.type='button';b.onclick=fn;return b};
function select(p,label,options,value){
  const l=add(p,'label',label,'analysisSetting144'),s=add(l,'select');
  s.setAttribute('aria-label',label);
  for(const [v,t] of options)s.add(new Option(t,v));
  s.value=String(value);return s;
}
const names={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
export function mountAnalysis(host,{fen,title='Position',allowed,onSave,onCoach,search=searchLines}){
  const original=legalPosition(fen),canonical=original.fen(),side=original.turn();
  const section=add(host,'section','','enginePanel144');
  add(section,'p','Compare legal Stockfish variations on your device. Evaluation is from the side to move: '+(side==='w'?'White':'Black')+'.');
  const controls=add(section,'div','','row140'),model=select(controls,'Engine',[['lite','Stockfish 19 Lite'],['full','Stockfish 19 Full']], 'lite');
  const count=select(controls,'Variations',[[1,'1'],[3,'3'],[5,'5'],[10,'10']],3);
  const depth=select(controls,'Search depth',[[8,'8 · Quick'],[12,'12 · Balanced'],[16,'16 · Deep'],[18,'18 · Extended']],12);
  const cost=add(section,'small','Lite uses the smaller bundled network.');
  model.onchange=()=>cost.textContent=model.value==='full'?'Full may download about 99 MB and use more memory. Choose Lite for slower devices.':'Lite uses the smaller bundled network.';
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
  let result=null,chosen=0,ply=0,flipped=side==='b',closed=false,controller=null,run=0;
  function draw(){
    const g=new Chess(canonical),line=result?.lines[chosen];
    for(const m of line?.pv.slice(0,ply)||[])g.move(m);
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
    board.setAttribute('aria-label',(g.turn()==='w'?'White':'Black')+' to move. '+['w','b'].map(color=>(color==='w'?'White: ':'Black: ')+pieces.filter(p=>p.color===color).map(p=>names[p.type]+' '+p.square).join(', ')).join('. '));
    prev.disabled=!ply;next.disabled=!line||ply>=line.pv.length;
    boardStatus.textContent=line?'Variation '+(chosen+1)+' · '+ply+' / '+line.pv.length+' half-moves':'Starting position';
  }
  function step(delta){ply=Math.max(0,Math.min(result?.lines[chosen]?.pv.length||0,ply+delta));draw()}
  function render(){
    right.replaceChildren();draw();
    if(!result?.lines.length)return;
    add(right,'strong','Verified variations · depth '+result.depth);
    for(const [i,line] of result.lines.entries()){
      const card=add(right,'article','','engineVariation144');
      const open=button(card,(i+1)+'. '+line.san[0]+' · '+scoreLabel(line,side),()=>{
        chosen=i;ply=0;render();
      });
      open.setAttribute('aria-pressed',String(i===chosen));
      add(card,'p',line.san.join(' '));
    }
    const snapshot=result,line=snapshot.lines[chosen],tools=add(right,'div','','row140');
    if(onSave)button(tools,'Save variation',async()=>{
      if(closed||!await allowed()||closed||result!==snapshot)return;
      onSave({title:'Engine line · '+line.san[0],fen:canonical,line:line.pv,
        note:'Stockfish 19 '+snapshot.engine+' · depth '+snapshot.depth+' · '+scoreLabel(line,side)+' from the '+(side==='w'?'White':'Black')+' perspective.'});
    },'primary');
    if(onCoach)button(tools,'Ask coach about this move',async()=>{
      if(closed||!await allowed()||closed||result!==snapshot)return;onCoach({fen:canonical,played:line.san[0],title});
    });
  }
  function busy(value){model.disabled=count.disabled=depth.disabled=go.disabled=value;stop.disabled=!value}
  async function start(){
    const job=++run;controller?.abort();controller=new AbortController();const signal=controller.signal;
    result=null;chosen=ply=0;render();busy(true);status.textContent='Checking whether analysis is available…';
    try{
      if(!await allowed())throw Error('Finish online games to use analysis.');
      if(closed||signal.aborted||job!==run)return;
      status.textContent='Starting Stockfish '+(model.value==='full'?'Full':'Lite')+'…';
      const data=await search(canonical,{depth:Number(depth.value),count:Number(count.value),full:model.value==='full',signal,
        onProgress:(d,target)=>{if(!closed&&job===run&&!signal.aborted&&!window.inMatch)status.textContent='Searching · depth '+d+' / '+target}});
      if(closed||signal.aborted||job!==run||!await allowed())return;
      if(closed||signal.aborted||job!==run)return;
      result=data;status.textContent=data.terminal||('Stockfish 19 '+data.engine+' · '+data.lines.length+' legal variations · depth '+data.depth+'/'+data.requestedDepth+(data.timedOut?' · time limit reached':data.complete?'':' · search ended before requested depth'));
      render();
    }catch(e){if(!closed&&job===run)status.textContent=e.name==='AbortError'?'Analysis stopped.':e.message||'Analysis unavailable.'}
    finally{if(!closed&&job===run){if(signal.aborted)status.textContent='Analysis stopped.';busy(false)}}
  }
  draw();
  return ()=>{closed=true;run++;controller?.abort()};
}
