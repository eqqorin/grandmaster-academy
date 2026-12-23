import {Chess} from './assets/chess.mjs';
import {initial,append,chapter,normalizeChapter,legal,moveNumber,symbols,parsePGN,exportPGN} from './studio-tree140.js';
export {parsePGN,exportPGN};
const files='abcdefgh', letters='kqrbnp', names=['king','queen','rook','bishop','knight','pawn'];
const colors={G:'#018136',B:'#1964de',R:'#d52929',Y:'#ef9b00'};
const add=(el,tag,str='',cls='')=>{
  const n=document.createElement(tag);if(cls)n.className=cls;
  n.textContent=str;el.append(n);return n;
};
function button(el,label,fn,cls=''){
  const n=add(el,'button',label,cls);n.type='button';n.onclick=fn;return n;
}
function choices(el,title,pairs,value,fn){
  const n=add(el,'select');n.setAttribute('aria-label',title);
  for(const [key,name] of pairs)n.add(new Option(name,key));
  n.value=value;n.onchange=()=>fn(n.value);return n;
}
export function marks(el,node,flipped){
  if(!node.marks?.length)return;
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 800 800');svg.setAttribute('aria-hidden','true');el.append(svg);
  const point=s=>{
    const x=files.indexOf(s[0])*100+50,y=(8-Number(s[1]))*100+50;
    return flipped?[800-x,800-y]:[x,y];
  };
  for(const mark of node.marks){
    const [x,y]=point(mark.slice(1)),arrow=mark.length===5;
    const shape=document.createElementNS(svg.namespaceURI,arrow?'path':'circle');
    shape.setAttribute('fill',colors[mark[0]]);
    if(!arrow)shape.setAttribute('fill-opacity','.23');
    if(arrow){
      const [a,b]=point(mark.slice(3)),d=Math.hypot(a-x,b-y);
      shape.setAttribute('transform','translate('+x+' '+y+') rotate('+Math.atan2(b-y,a-x)*180/Math.PI+')');
      shape.setAttribute('d','M0 -8 H'+(d-36)+' v-16 l36 24 -36 24 v-16 H0 Z');
    }else{
      for(const [k,v] of Object.entries({cx:x,cy:y,r:43,stroke:colors[mark[0]],'stroke-width':10}))shape.setAttribute(k,v);
    }
    svg.append(shape);
  }
}
export function dueDate(prior,success,now=Date.now()){
  const streak=success?Math.min(6,(prior?.streak||0)+1):0;
  return {streak,due:now+[600000,86400000,259200000,604800000,1209600000,2592000000,5184000000][streak]};
}
// Search only the already-open document. Keep paths and chapter indexes so
// a result can be resolved through follow(), never creating a new variation.
export function studyMatches(chapters,query,limit=50){
  const terms=String(query||'').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if(!terms.length||terms.join('').length<2||terms.join('').length>120)return [];
  const results=[];
  for(const [index,c] of chapters.entries()){
    const stack=[{node:c.root,parent:null}];
    while(stack.length){
      const item=stack.pop(),n=item.node;
      const hay=[item.parent?'':c.title,n.san,n.note,n.question].filter(Boolean).join(' ').toLowerCase();
      if(terms.every(t=>hay.includes(t))){
        const history=[];for(let p=item;p?.parent;p=p.parent)history.push(p.node.san);
        results.push({index,history:history.reverse(),chapter:c.title,san:n.san||'Start',text:String(n.note||n.question||'').slice(0,150)});
        if(results.length>=limit)return results;
      }
      for(let i=n.kids.length-1;i>=0;i--)stack.push({node:n.kids[i],parent:item});
    }
  }
  return results;
}
export function mountStudio(host,book,options={}){
  const chapters=book.chapters?.length?book.chapters.map(normalizeChapter):[chapter('Chapter 1')];
  book.chapters=chapters;
  const guided=Boolean(options.quizOnly),editable=!options.readonly&&!guided;
  let destroyed=false,credit=true,undoDeletion=null;
  let ci=0,c=chapters[0],game=new Chess(c.fen),path=[c.root],node=c.root,flipped=false,source='',tool='move',color='G';
  let quiz=null,side='both',promptOnly=guided||Boolean(options.promptOnly),down='',promotion=null;
  const key='studio140-recall:'+options.practiceKey;
  let records={};
  try{if(!guided&&options.practiceKey)records=JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{}
  const change=()=>{if(editable){undoDeletion=null;panel.querySelector('.st-undo')?.remove();options.change?.(book)}};
  const position=()=>({fen:game.fen(),previousFen:game.history({verbose:true}).at(-1)?.before||null,san:node.san||'',history:game.history(),chapter:c.title,index:ci,practicing:!!quiz});
  host.replaceChildren();
  const studio=add(host,'div','','studio140'),header=add(studio,'div','','st-row st-top');
  const grid=add(studio,'div','','st-grid'),left=add(grid,'div','','st-left');
  const turn=add(left,'div','','st-row st-turn'),board=add(left,'div','','board st-board');
  const promo=add(left,'div','','st-row st-promo'),nav=add(left,'div','','st-row st-nav');
  const message=add(left,'div','','st-message');message.setAttribute('role','status');
  const panel=add(grid,'div','','st-panel');
  const tell=s=>{message.textContent=s};
  function draw(){
    const focus=document.activeElement?.dataset?.stSquare;
    window.academyDrag?.(board,game,()=>source,()=>!destroyed&&tool==="move"&&!promotion&&!quiz?.answered);
    board.replaceChildren();
    const targets=source&&tool==='move'?game.moves({square:source,verbose:true}):[];
    const prev=game.history({verbose:true}).at(-1);
    for(let i=0;i<64;i++){
      const j=flipped?63-i:i,s=files[j%8]+(8-(j>>3)),piece=game.get(s),k=piece?letters.indexOf(piece.type):-1;
      const b=button(board,'',()=>select(s),'sq '+(((j%8)+(j>>3))%2?'dark':'light')+(piece?.color==='w'?' white':' black'));
      b.dataset.stSquare=s;b.dataset.square=s;
      b.setAttribute('aria-label',s+(piece?' '+(piece.color==='w'?'white ':'black ')+names[k]:''));
      if(piece){
        const ix=k+(piece.color==='w'?0:6);
        if(window.academyPiece){ const icon=add(b,'span','','piece-custom');icon.dataset.original=String(ix);icon.append(window.academyPiece(ix)) }
        else b.textContent='♔♕♖♗♘♙♚♛♜♝♞♟'[ix];
      }
      if(prev?.to===s||prev?.from===s)b.classList.add('last');
      if(source===s)b.classList.add('selected');
      if(targets.some(m=>m.to===s))b.classList.add('st-legal');
      const coord=add(b,'span','','coord');coord.dataset.letter=s[0];coord.dataset.number=s[1];
      if(focus===s)b.focus({preventScroll:true});
    }
    if(!quiz||quiz.answered)marks(board,node,flipped);
  }
  let right='';
  board.oncontextmenu=e=>{if(editable&&!quiz)e.preventDefault()};
  board.onpointerdown=e=>{
    right=editable&&!quiz&&e.button===2?e.target.closest('[data-st-square]')?.dataset.stSquare:'';
    down=tool==='arrow'&&e.button===0?e.target.closest('[data-st-square]')?.dataset.stSquare:''};
  board.onpointercancel=()=>right=down='';
  board.onpointerup=e=>{
    const dest=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-st-square]')?.dataset.stSquare;
    const start=right;right='';
    if(start&&editable&&!quiz&&e.button===2){
      if(!dest||!board.contains(document.elementFromPoint(e.clientX,e.clientY)))return;
      const id=(e.shiftKey?'R':e.altKey?'B':'G')+start+(dest===start?'':dest);
      toggleMark(id);source='';draw();return;
    }
    const origin=down;down='';
    if(origin&&dest&&origin!==dest&&tool==='arrow'&&board.contains(document.elementFromPoint(e.clientX,e.clientY))){
      source=origin;select(dest);
    }
  };
  function toggleMark(id){
    node.marks??=[];
    if(node.marks.includes(id))node.marks=node.marks.filter(m=>m!==id);
    else if(node.marks.length<128)node.marks.push(id);
    if(!node.marks.length)delete node.marks;
    change();
  }
  function select(s){
    if(promotion||quiz?.answered)return;
    if(tool!=='move'){
      if(tool==='arrow'&&!source){source=s;draw();tell('Choose the arrow tip.');return}
      const id=color+(tool==='arrow'?source:'')+s;
      if(source!==s){
        toggleMark(id);
      }
      source='';draw();tell('');return;
    }
    if(game.get(s)?.color===game.turn()){
      source=source===s?'':s;draw();return;
    }
    if(!source)return;
    const from=source;source='';
    const candidates=game.moves({square:from,verbose:true}).filter(m=>m.to===s);
    if(!candidates.length){draw();tell('That move is not legal.');return}
    if(candidates.length>1){
      promotion=candidates;draw();
      for(const m of candidates)button(promo,'Promote to '+names[letters.indexOf(m.promotion)],()=>play(m));
      button(promo,'Cancel',()=>{promotion=null;promo.replaceChildren()});return;
    }
    play(candidates[0]);
  }
  function play(m){
    promotion=null;promo.replaceChildren();
    if(quiz){
      if(!node.kids.some(k=>k.san===m.san)){
        let feedback='Legal, but outside this lesson. Try another move.';
        if(options.exitCheck&&credit&&!quiz.missed){
          try{options.onAnswer?.({chapterIndex:ci,success:false,fen:game.fen(),san:node.kids[0].san,attempt:true})}
          catch{feedback+=' Progress could not be saved.'}
        }
        quiz.missed=true;draw();tell(feedback);return;
      }
      answer(m.san,!quiz.missed);return;
    }
    const existing=node.kids.find(k=>k.san===m.san);
    if(!existing&&!editable){draw();tell('This line is outside the shared study.');return}
    const next=existing||append(node,m.san);
    window.academySound?.move(m);
    if(!existing)change();
    jump([...path,next]);
  }
  function jump(nodes,idx=ci,feedback=''){
    if(destroyed)return false;
    const next=chapters[idx],g=new Chess(next.fen);
    for(const k of nodes.slice(1)){
      if(!legal(g,k.san)){tell('This line contains an invalid move.');return false}
    }
    ci=idx;c=next;path=nodes;node=path.at(-1);game=g;source='';promotion=null;tool='move';promo.replaceChildren();
    render();tell(feedback);options.position?.(position());return true;
  }
  function open(i){jump([chapters[i].root],i)}
  // Resolve a complete saved variation before changing the displayed board.
  // An old link or collaborator cannot add moves or interrupt a question.
  function follow(index,history){
    if(destroyed||quiz||!Number.isInteger(index)||!chapters[index]||
      !Array.isArray(history)||history.length>20000)return false;
    const nodes=[chapters[index].root];
    for(const san of history){
      if(typeof san!=='string'||san==='--')return false;
      const child=nodes.at(-1).kids.find(k=>k.san===san);
      if(!child)return false;
      nodes.push(child);
    }
    return jump(nodes,index);
  }
  function searchTools(){
    const details=add(panel,'details');add(details,'summary','Find in study');
    const input=add(details,'input');input.type='search';input.maxLength=120;
    input.placeholder='Chapter, move or note';input.setAttribute('aria-label','Find in study');
    const list=add(details,'div'),note=add(details,'small');note.setAttribute('role','status');
    const run=()=>{
      list.replaceChildren();
      const query=input.value.trim(),matches=studyMatches(chapters,query);
      note.textContent=query.length<2?'Enter at least two characters.':matches.length===50?'First 50 matching positions.':matches.length+' matching positions.';
      for(const r of matches){
        const item=add(list,'div','','st-row');
        button(item,r.chapter+' · '+r.san,()=>follow(r.index,r.history));
        if(r.text)add(item,'small',r.text);
      }
    };
    input.oninput=run;
    button(details,'Search study',run);
  }
  function outline(){
    const tree=add(panel,'div','','st-tree');
    const parent=new Map(),stack=[{n:c.root,ply:0,indent:0,line:null}];
    let selected;
    while(stack.length){
      const {n,ply,indent,line}=stack.pop();
      const row=line||add(tree,'div','','st-line');
      if(indent&&!line)row.style.setProperty('--indent',Math.min(indent,5));
      const label=ply?moveNumber(c.fen,ply-1)+' '+n.san+(symbols[n.nag?.slice(1)]||n.nag||''):'Start';
      const b=button(row,label+(n.question?' ◇':'')+(n.note?' •':''),()=>{
        const nodes=[];for(let k=n;k;k=parent.get(k))nodes.push(k);
        jump(nodes.reverse());
      });
      if(n===node){selected=b;b.setAttribute('aria-current','step')}
      if(n===node){b.dataset.base=label;b.title=n.note||n.question||''}
      for(let i=n.kids.length-1;i>=0;i--){
        const k=n.kids[i];parent.set(k,n);stack.push({n:k,ply:ply+1,indent:indent+(n.kids.length>1?1:0),line:n.kids.length>1?null:row});
      }
    }
    if(selected)tree.scrollTop=selected.offsetTop-tree.clientHeight/2;
  }
  function updateBadge(){
    const b=panel.querySelector('[aria-current]');
    if(!b)return;
    b.title=node.note||node.question||'';
    b.textContent=b.dataset.base+(node.question?' ◇':'')+(node.note?' •':'');
  }
  function notes(){
    if(!editable){
      if(node.question)add(panel,'strong',node.question);
      if(node.note)add(panel,'p',node.note);
      return;
    }
    const l=add(panel,'label','Position notes','st-field');
    const memo=add(l,'textarea');memo.rows=2;memo.maxLength=4000;memo.value=node.note||'';
    memo.placeholder='Explain a plan or a better move…';
    memo.oninput=()=>{if(memo.value)node.note=memo.value;else delete node.note;updateBadge();change()};
    const settings=add(panel,'details');add(settings,'summary','Create a quiz');
    add(settings,'p','Ask a question before the next move. All saved replies count. Put feedback in the next position’s notes.');
    const q=add(settings,'textarea');q.setAttribute('aria-label','Quiz question');q.rows=2;q.maxLength=300;q.value=node.question||'';
    q.placeholder='Can you find the winning move?';
    q.oninput=()=>{if(q.value.trim())node.question=q.value;else delete node.question;updateBadge();change()};
    if(node.question)settings.open=true;
    button(settings,'Try this position',()=>start('here'));
  }
  function annotations(){
    const row=add(left,'div','','st-row st-annotations');
    for(const [key,name] of [['move','Move'],['arrow','Arrow'],['ring','Circle']]){
      const b=button(row,name,()=>{
        tool=key;source='';draw();
        for(const el of row.querySelectorAll('[aria-pressed]'))el.setAttribute('aria-pressed',String(el===b));
        tell(key==='arrow'?'Select two squares. Repeat to erase.':key==='ring'?'Select a square. Repeat to erase.':'');
      });
      b.setAttribute('aria-pressed',String(key===tool));
    }
    choices(row,'Annotation color',[['G','Green'],['B','Blue'],['R','Red'],['Y','Gold']],color,v=>color=v);
    button(row,'Clear marks',()=>{delete node.marks;source='';change();draw()});
  }
  function chapterTools(){
    const details=add(panel,'details');add(details,'summary','Chapters and PGN');
    const title=add(details,'input');title.value=c.title;title.maxLength=120;
    title.setAttribute('aria-label','Chapter title');
    title.oninput=()=>{c.title=title.value.trim()||'Untitled chapter';header.querySelector('select').options[ci].textContent=c.title;change()};
    const row=add(details,'div','','st-row');
    button(row,'New chapter',()=>create(initial));
    button(row,'Start here',()=>create(game.fen()));
    function create(fen){chapters.push(chapter('Chapter '+(chapters.length+1),fen));change();open(chapters.length-1)}
    if(chapters.length>1)button(row,'Remove chapter',()=>{
      if(confirm('Remove this chapter, its notes and all lines?')){
        const index=ci,removed=chapters.splice(ci,1)[0];change();
        undoDeletion=()=>{chapters.splice(index,0,removed);change();open(index);tell('Chapter restored.')};
        open(Math.max(0,index-1));tell('Chapter removed. Undo is available until the next edit.');
      }
    });
    const pgn=add(details,'textarea');pgn.rows=4;pgn.placeholder='Paste PGN with variations or a FEN position';
    pgn.setAttribute('aria-label','Import PGN or FEN');
    const status=add(details,'small');status.setAttribute('role','status');
    button(details,'Add to study',()=>{
      try{
        const raw=pgn.value.trim();
        const games=/^[prnbqkPRNBQK1-8]+\//.test(raw)?[chapter('Position',raw)]:parsePGN(raw);
        const i=chapters.length;chapters.push(...games);change();open(i);
      }catch(e){status.textContent=e.message}
    });
  }
  function download(){
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([exportPGN(book)],{type:'application/x-chess-pgn'}));
    a.download='academy-variations.pgn';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  }
  function cards(){
    const list=[],now=Date.now();
    for(const [index,part] of chapters.entries()){
      const stack=[{n:part.root,parent:null,turn:part.fen.split(' ')[1],id:''}];
      while(stack.length){
        const p=stack.pop(),n=p.n;
        if(!n.kids.length)continue;
        if((side==='both'||side===p.turn)&&(!promptOnly||n.question)){
          const id=part.fen+' '+p.id+' '+n.kids.map(k=>k.san).sort().join(',');
          const due=Number(records[id]?.due)||0;
          list.push({p,index,id,due,ready:due<=now});
        }
        for(let i=n.kids.length-1;i>=0;i--){
          const k=n.kids[i];stack.push({n:k,parent:p,turn:p.turn==='w'?'b':'w',id:p.id+' '+k.san});
        }
      }
    }
    return list;
  }
  function recallTools(){
    const box=add(panel,'details');add(box,'summary','Repertoire practice');
    add(box,'p','Recall your saved moves across all chapters. Correct answers return after 1, 3, 7, 14, 30 and 60 days. Misses return after 10 minutes. This schedule stays on this device.');
    const r=add(box,'div','','st-row');
    const count=add(box,'small');
    function update(){
      const all=cards();count.textContent=all.filter(t=>t.ready).length+' due · '+all.length+' positions';
    }
    box.ontoggle=()=>{if(box.open)update()};
    choices(r,'Practice as',[['both','Both sides'],['w','White'],['b','Black']],side,v=>{side=v;update()});
    choices(r,'Practice selection',[['all','Every move'],['quizzes','Quizzes only']],promptOnly?'quizzes':'all',v=>{promptOnly=v==='quizzes';update()});
    const actions=add(box,'div','','st-row');
    button(actions,'Practice due',()=>start('due'),'primary');
    button(actions,'Rehearse all',()=>start('all'));
  }
  function start(mode='due'){
    if(quiz||destroyed)return;
    let queue;
    if(guided){
      // Keep the engine continuation in order, independent of repertoire due dates.
      queue=cards();
      if(!queue.length){tell('No quiz questions in this study.');return}
    }else if(mode==='here'){
      if(!node.kids.length){tell('Save at least one reply first.');return}
      const oldSide=side,oldFilter=promptOnly;side='both';promptOnly=false;
      queue=cards().filter(t=>t.p.n===node);side=oldSide;promptOnly=oldFilter;
    }else{
      const all=cards();
      queue=all.filter(t=>mode==='all'||t.ready).sort((a,b)=>Number(!!b.p.n.question)-Number(!!a.p.n.question)||a.due-b.due);
      if(!queue.length){
        if(!all.length)tell('No moves in this selection. Add a line or adjust Repertoire practice.');
        else tell('All caught up. Next review '+new Date(Math.min(...all.map(t=>t.due))).toLocaleString()+'.');
        return;
      }
    }
    quiz={queue,i:0,score:0,returnTo:{ci,path,flipped}};
    nextCard();
  }
  function nextCard(){
    const card=quiz.queue[quiz.i];
    if(!card){stop('Practice complete · '+quiz.score+' of '+quiz.queue.length+' correct on the first try.');return}
    const nodes=[];
    for(let p=card.p;p;p=p.parent)nodes.push(p.n);
    quiz.missed=false;quiz.answered=false;
    flipped=card.p.turn==='b';
    if(!jump(nodes.reverse(),card.index))stop('This study contains an invalid move.');
  }
  function answer(san,success){
    if(destroyed||!quiz||quiz.answered)return;
    const card=quiz.queue[quiz.i],next=node.kids.find(k=>k.san===san);
    if(!next||card.p.n!==node||card.index!==ci)return;
    if(!game.moves().includes(san)){stop('The saved move is invalid.');return}
    quiz.answered=true;
    if(success)quiz.score++;
    let msg=(success?'Correct. ':'Review this move. ')+san+'.';
    if(credit&&options.onAnswer){
      try{
        const feedback=options.onAnswer({chapterIndex:ci,success,fen:game.fen(),san});
        if(typeof feedback==='string'&&feedback)msg+=' '+feedback;
      }catch{msg+=' Progress could not be saved.'}
    }
    if(!guided&&card.ready){
      const record=dueDate(records[card.id],success);records[card.id]=record;
      if(options.practiceKey){
        try{localStorage.setItem(key,JSON.stringify(records));msg+=' Next review '+new Date(record.due).toLocaleString()+'.'}
        catch{msg+=' Progress could not be saved on this device.'}
      }
    }
    if(!jump([...path,next],ci,msg))stop('The saved move is invalid.');
  }
  function stop(msg=''){
    // Only the uninterrupted first run earns credit. Later practice is a
    // rehearsal, even if the player has browsed the answers in the tree.
    if(guided)credit=false;
    const back=quiz.returnTo;quiz=null;flipped=back.flipped;jump(back.path,back.ci,msg);
  }
  function render(){
    for(const el of [header,turn,nav,panel])el.replaceChildren();
    left.querySelector('.st-annotations')?.remove();
    add(turn,'strong',game.isCheckmate()?'Checkmate':game.isStalemate()?'Stalemate':(game.turn()==='w'?'White':'Black')+' to move'+(game.inCheck()?' · Check':''));
    button(turn,'Flip',()=>{flipped=!flipped;draw()});
    draw();
    if(quiz){
      add(header,'strong','Practice · '+(quiz.i+1)+' of '+quiz.queue.length);
      button(header,'End practice',options.exitCheck||(()=>stop()));
      add(panel,'small',c.title);
      if(quiz.answered){
        add(panel,'strong',node.san);
        if(node.note)add(panel,'p',node.note);
        const round=quiz,index=quiz.i;
        button(nav,index+1<quiz.queue.length?'Next position':'Finish',()=>{
          if(quiz!==round||quiz.i!==index||!quiz.answered)return;
          quiz.i++;
          if(options.exitCheck&&quiz.i>=quiz.queue.length){options.exitCheck();return}
          nextCard();
        },'primary');
      }else{
        add(header,'strong',node.question||'Play a saved reply.','st-question');
        if(node.kids.length>1)add(panel,'p','Any saved reply counts.');
        button(nav,'Show answer',()=>answer(node.kids[0].san,false));
      }
      return;
    }
    if(options.exit)button(header,'‹ Library',options.exit);
    choices(header,'Chapter',chapters.map((p,i)=>[i,(i+1)+'. '+p.title]),ci,v=>open(Number(v)));
    if(editable)button(header,'+ Chapter',()=>{chapters.push(chapter('Chapter '+(chapters.length+1)));change();open(chapters.length-1)});
    button(header,'Export PGN',download);
    button(header,'Practice',()=>start(),'primary');
    const back=path.length===1,leaf=!node.kids.length;
    button(nav,'Start',()=>open(ci)).disabled=back;
    button(nav,'← Back',()=>jump(path.slice(0,-1))).disabled=back;
    button(nav,'Next →',()=>jump([...path,node.kids[0]])).disabled=leaf;
    button(nav,'End',()=>{
      const end=path.slice();while(end.at(-1).kids.length)end.push(end.at(-1).kids[0]);jump(end);
    }).disabled=leaf;
    if(editable)annotations();
    const head=add(panel,'div','','st-row st-head');
    add(head,'strong','Move tree');
    if(options.ask)button(head,'Ask coach',()=>options.ask(position()),'primary');
    if(options.analyze)button(head,'Analyze position',()=>options.analyze(position()));
    if(options.explore)button(head,'Position explorer',()=>options.explore(position()));
    if(node.kids.length>1){
      const r=add(panel,'div','','st-row');
      for(const k of node.kids)button(r,k.san,()=>jump([...path,k]));
    }
    searchTools();
    if(editable&&undoDeletion){const action=undoDeletion;button(panel,'Undo last deletion',()=>{if(undoDeletion===action)action()},'st-undo');}
    outline();
    if(editable){
      if(!back){
        const row=add(panel,'div','','st-row');
        const parent=path.at(-2),k=parent.kids.indexOf(node);
        choices(row,'Move annotation',symbols.map((s,i)=>['$'+i,s||'Symbol']),node.nag||'$0',v=>{
          if(v==='$0')delete node.nag;else node.nag=v;change();render();
        });
        if(k>0)button(row,'Make main line',()=>{parent.kids.splice(k,1);parent.kids.unshift(node);change();render()});
        button(row,'Cut line',()=>{
          if(confirm('Remove '+node.san+' and all following moves in this line?')){
            const index=ci,priorPath=path.slice(),removed=parent.kids.splice(k,1)[0];
            change();
            undoDeletion=()=>{parent.kids.splice(k,0,removed);change();jump(priorPath,index,'Line restored.')};
            jump(path.slice(0,-1),ci,'Line removed. Undo is available until the next edit.');
          }
        });
      }else add(panel,'small','Play a move from any position to add a line. Select a move to revisit it.');
    }
    notes();if(!guided)recallTools();
    if(editable)chapterTools();
  }
  const initialPath=options.initialPath;
  if(guided||!initialPath||!follow(initialPath.index,initialPath.history))open(0);
  if(options.practice||guided)start();
  return {position,follow,practice:()=>start(),destroy:()=>{destroyed=true;studio.remove()}};
}
