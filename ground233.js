/*! GM Academy • Chessground 10.5.0, Lichess contributors, GPL-3.0-or-later. See LICENSES.md. */
import * as drag from '@lichess-org/chessground/drag';
import * as draw from '@lichess-org/chessground/draw';
import {Chessground} from '@lichess-org/chessground';

const theme=window.academyBoardTheme;
const boards=new WeakMap(), active=new Map();
const roles=['king','queen','rook','bishop','knight','pawn'];
const sets={...window.academyCraft,spire:"Spire",bastion:"Bastion"};
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function pieceMotion(){
  const field=(globalThis.academyViews ?? document).getElementById('motion85');
  const duration=reduced.matches || window.academyEco ? 0 : Number(field?.value ?? 155);
  return {enabled:duration>0,duration};
}
function syncPieceMotion(){
  // Do not reconfigure the position or cancel an active selection or drag.
  const motion=pieceMotion();
  for(const {api} of active.values()){
    const animation=api.state.animation;
    Object.assign(animation,motion);
    if(!motion.enabled)animation.current=undefined;
  }
}
document.addEventListener('change',event=>{
  if(event.target.id==='motion85'||event.target.id==='eco84')syncPieceMotion();
});
window.addEventListener('academyReady',syncPieceMotion);
reduced.addEventListener?.('change',syncPieceMotion);
const colors=c=>c==='w'?'white':'black';
const current=()=>document.body.dataset.pieceStyle||theme.read().piece;
let painted;
function artwork(){
  const style=current();
  if(painted===style)return;
  painted=style;
  if(!Object.hasOwn(sets,style))return;
  for(let i=0;i<12;i++){
    const svg=window.academyPiece(i);
    const xml=new XMLSerializer().serializeToString(svg);
    document.documentElement.style.setProperty('--'+colors(i<6?'w':'b')+'-'+roles[i%6],
      'url("data:image/svg+xml,'+encodeURIComponent(xml)+'")');
  }
}

// Keep the accessible grid intact. Its existing handlers still adjudicate
// every move, including promotion dialogs, training lines and network sends.
function release(root){
  const live=active.get(root);
  if(!live)return;
  live.abort.abort();
  drag.cancel(live.api.state);
  draw.cancel(live.api.state);
  live.api.destroy();
  live.observer.disconnect();
  live.wrap.remove();
  root.classList.remove('under233');
  active.delete(root);
}
function place(root,wrap){
  const parent=wrap.offsetParent;
  if(!parent)return;
  const r=root.getBoundingClientRect(), p=parent.getBoundingClientRect();
  const x=r.left-p.left+parent.scrollLeft-parent.clientLeft+root.clientLeft;
  const y=r.top-p.top+parent.scrollTop-parent.clientTop+root.clientTop;
  Object.assign(wrap.style,{left:x+'px',top:y+'px',width:root.clientWidth+'px',height:root.clientHeight+'px'});
}
function targets(game){
  const map=new Map();
  for(const {from,to} of game.moves({verbose:true})){
    if(!map.has(from))map.set(from,[]);
    if(!map.get(from).includes(to))map.get(from).push(to);
  }
  return map;
}
function render(root,force=false){
  const state=boards.get(root);
  if(!state || !root.isConnected || !root.clientWidth || document.hidden ||
    !Object.hasOwn(sets,current()) || state.passthrough ||
    root.matches('#aboard:is(.blind84 *),:has(.coachSquare,.preSquare,.mateCrown)'))
    return release(root);
  const {game,flip,last,locked,fen}=state;
  let live=active.get(root);
  if(live && live.wrap.parentNode!==root.parentNode){release(root);live=null}
  if(live && live.key===state.key && !force)return;
  artwork();
  const turnColor=colors(game.turn());
  const dests=locked?new Map():targets(game);
  const config={
    // A reply can arrive between the two taps of a premove. Restore only
    // a playable source, never a destination or an unconfirmed move.
    selected:dests.has(state.selected)?state.selected:undefined,
    highlight: {lastMove:true,check:true,custom:new Map((state.hint||[]).map(s=>[s,"hint233"]))},
    fen,turnColor,orientation:flip?'black':'white',check:game.isCheck(),
    lastMove:last?.from && last?.to?[last.from,last.to]:undefined,
    coordinates:document.body.dataset.coords!=='off',
    animation:pieceMotion(),
    premovable:{enabled:false},
    movable:{free:false,color:locked?undefined:turnColor,dests,showDests:true,rookCastle:false,
      events:{after(from,to){
        if(!root.isConnected || active.get(root)!==live || boards.get(root)?.key!==state.key || boards.get(root).game.fen()!==fen)return;
        const button=s=>root.querySelector('[data-square="'+s+'"],[data-at="'+s+'"] button');
        try{
          if(!button(from)?.matches('.selected,.chosen,[aria-pressed=true]') || root.id==='ctboard' || state.alwaysSelect)
            button(from)?.click();
          button(to)?.click();
        }finally{
          // A rejected answer or a pending promotion leaves the model unchanged.
          if(boards.get(root)?.key===state.key)render(root,true);
        }
      }}},
    draggable:{enabled:!locked,showGhost:true},selectable:{enabled:!locked},
    drawable:{enabled:true,visible:true,defaultSnapToValidMove:false,
      brushes:{green:{key:'y',color:'#ffda19',opacity:.9,lineWidth:10}}}
  };
  if(live){
    live.key=state.key;
    live.api.cancelMove();
    const changed=live.api.state.coordinates!==config.coordinates;
    live.api.set(config);
    if(changed)live.api.redrawAll();
    place(root,live.wrap);
    return;
  }
  const wrap=document.createElement('div');
  wrap.className='surface233';
  wrap.setAttribute('aria-hidden','true');
  wrap.dataset.for=root.id;
  if(getComputedStyle(root.parentElement).position==='static')root.parentElement.classList.add('relative233');
  // Keep the optional accessible reader immediately adjacent to its grid.
  root.parentElement.append(wrap);
  place(root,wrap);
  const api=Chessground(wrap,config);
  // The surface has its own ResizeObserver. Resizing it during delivery
  // can leave WebKit with undelivered notifications during rotation.
  const observer=new ResizeObserver(()=>requestAnimationFrame(()=>{
    if(!wrap.isConnected)return;
    if(!root.clientWidth)release(root);else place(root,wrap);
  }));
  observer.observe(root);observer.observe(root.parentElement);
  const abort=new AbortController(), {signal}=abort;
  live={api,wrap,observer,key:state.key,abort};
  active.set(root,live);
  root.classList.add('under233');
  // The accessible squares are the actual hit targets for mouse, touch
  // and assistive technologies. Pass trusted starts to Chessground without
  // synthesizing mouse events. Its document handlers finish the gesture.
  function begin(e){
    if(!e.isTrusted)return;
    const s=api.state;
    // A dialog can shift without resizing its board. Re-read its origin
    // once for the gesture rather than using bounds from the previous turn.
    if(!window.PointerEvent)s.dom.bounds.clear();
    if(s.draggable.current)drag.cancel(s);
    if(s.drawable.current)draw.cancel(s);
    if(e.button===2 || e.shiftKey)draw.start(s,e);
    else{
      // Commit a second tap during this event. A queued callback may arrive
      // after a timed puzzle advances or a server update replaces the board.
      const point=e.touches?.[0] || e;
      const cell=e.target.closest('[data-square],[data-at]');
      const to=cell?.dataset.square || cell?.dataset.at || api.getKeyAtDomPos([point.clientX,point.clientY]);
      const current=boards.get(root);
      // Timed trainers own their selection and scoring synchronously. Keep
      // taps in sync even during the first resize after starting a new run.
      if(current?.onSquare && !current.locked && to){
        e.preventDefault();
        const own=current.game.get(to)?.color===current.game.turn();
        if(own)drag.start(s,e);
        else api.cancelMove();
        current.onSquare(to);
        return;
      }
      const from=s.selected;
      if(from && s.movable.dests?.get(from)?.includes(to)){
        e.preventDefault();
        api.cancelMove();
        s.movable.events.after(from,to);
      }else drag.start(s,e);
    }
  }
  root.addEventListener('mousedown',begin,{signal});
  // Android may deliver the release before the next animation frame.
  // Preserve Chessground's single end handler, including legality and promotion.
  let contact;
  root.addEventListener('touchstart',e=>{
    if(!e.isTrusted)return;
    contact=undefined;
    if(e.touches.length!==1){drag.cancel(api.state);return}
    begin(e);
    const pickup=api.state.draggable.current;
    if(pickup)contact={pickup,id:e.touches[0].identifier};
  },{passive:false,signal});
  root.addEventListener('touchend',e=>{
    if(!e.isTrusted || !contact)return;
    const held=contact;
    contact=undefined;
    finishTouch233(api.state,held,e);
  },{capture:true,signal});
  root.addEventListener('contextmenu',e=>e.preventDefault(),{signal});
  root.addEventListener('touchcancel',()=>{contact=undefined;drag.cancel(api.state);draw.cancel(api.state)},{signal});
  // Suppress the compatibility click only. Keyboard and accessibility
  // clicks must still reach the existing per-square handlers.
  root.addEventListener('click',e=>{
    if(e.isTrusted && e.detail){e.preventDefault();e.stopImmediatePropagation()}
  },{capture:true,signal});
  // Invalid drops do not trigger Chessground's successful-move callback.
  let source;
  root.addEventListener('pointerdown',e=>{
    e.stopImmediatePropagation();
    api.state.dom.bounds.clear();
    if(e.button!==0)return;
    const key=api.getKeyAtDomPos([e.clientX,e.clientY]);
    source=api.state.movable.dests?.has(key)?key:api.state.selected;
  },{capture:true,signal});
  root.addEventListener('pointerup',e=>{
    const key=api.getKeyAtDomPos([e.clientX,e.clientY]), map=api.state.movable.dests;
    if(map && source && key && source!==key && !map?.has(key) && !map?.get(source)?.includes(key))
      window.academySound?.play('illegal');
    source=null;
  },{signal});
}
function finishTouch233(s,held,e){
  const cur=s.draggable.current;
  if(!cur || cur!==held.pickup)return;
  const point=e.changedTouches[0];
  if(e.touches.length || e.changedTouches.length!==1 || point.identifier!==held.id ||
     e.target!==cur.originTarget || !Number.isFinite(point.clientX) || !Number.isFinite(point.clientY)){
    drag.cancel(s);
    return;
  }
  const {clientX:x,clientY:y}=point;
  cur.pos=[x,y];
  if(Math.hypot(x-cur.origPos[0],y-cur.origPos[1])>=s.draggable.distance)
    cur.started=true;
}
function refresh(force=false){
  for(const root of active.keys())if(!root.isConnected || !root.clientWidth)release(root);
  for(const root of document.querySelectorAll('[data-ground233]'))render(root,force);
}
window.refreshGround233=()=>{
  artwork();
  for(const root of document.querySelectorAll('[data-ground233]')){
    const live=active.get(root);
    if(live && Object.hasOwn(sets,current())){
      const coordinates=document.body.dataset.coords!=='off';
      if(coordinates!==live.api.state.coordinates){
        live.api.set({coordinates});
        live.api.redrawAll();
      }
    }else render(root);
  }
};
window.ground233=(root,game,flip,last,options={})=>{
  if(!root)return;
  if(!game){
    release(root);
    boards.delete(root);
    delete root.dataset.ground233;
    return;
  }
  const fen=game.fen();
  const key=[fen,flip,options.locked,options.passthrough,options.hint,options.selected,last?.from,last?.to].join('|');
  boards.set(root,{game,fen,flip,last,key,...options});
  root.dataset.ground233='';
  render(root);
};
let frame;
function schedule(){
  if(!frame)frame=requestAnimationFrame(()=>{frame=0;refresh()});
}
new MutationObserver(records=>{
  for(const r of records){
    if(r.type==='attributes'){
      if(r.target.matches('[data-ground233]') || r.target.querySelector?.('[data-ground233]') ||
         r.target.matches('.coachSquare,.preSquare') || /coachSquare|preSquare/.test(r.oldValue))return schedule();
    }else for(const n of [...r.addedNodes,...r.removedNodes])
      if(n.nodeType===1 && (n.hasAttribute('data-ground233')||n.querySelector('[data-ground233]')))return schedule();
  }
}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeOldValue:true,
  attributeFilter:['class','hidden','open']});
for(const name of ['visit','resize','pageshow'])window.addEventListener(name,schedule);
window.addEventListener('pagehide',()=>active.forEach((_,root)=>release(root)));
document.addEventListener('visibilitychange',()=>refresh());

function openDrawer(){
  const sound=window.academySound;
  const dialog=document.createElement('dialog');
  dialog.id='appearance233';
  dialog.setAttribute('aria-labelledby','title233');
  dialog.innerHTML=`<form method="dialog">
    <div class="header233"><div><b class="studio234">Academy Studio</b><strong id="title233">Board, Pieces &amp; Sound</strong></div><button aria-label="Close">×</button></div>
    <div class="options233">
      <div class="board234">
        <div class="sample233" role="group" aria-label="Inspect a piece"></div>
        <button type="button" name="zoom">Full board</button>
      </div>
      <div class="choices233">
        <label>Board theme<select name="boardTheme"></select></label>
        <label>Piece set<select name="pieceSet"></select></label>
        <label>Sound pack<select name="pack"></select></label>
        <label class="mute233"><input type="checkbox" name="mute"> Mute sounds</label>
        <label>Volume<input name="level" type="range" min="0" max="100" step="5"></label>
      </div>
    </div>
    <div class="packs234" aria-label="Audition sound packs"></div>
    <div class="listen233"><label>Preview sound<select name="cue"></select></label>
    <button type="button" name="preview">▶ Play</button><button class="done233">Done</button></div>
    <small role="status"></small></form>`;
  const f=dialog.querySelector('form').elements;
  const cfg=theme.read(),settings=sound.getSettings();
  function populate(select,featured,choices){
    const previous=document.createElement('optgroup');
    previous.label='Previous collection';
    for(const [id,label] of Object.entries(choices)){
      const option=new Option(Array.isArray(label)?label[0]:label,id);
      (Object.hasOwn(featured,id)?select:previous).append(option);
    }
    select.append(previous);
  }
  populate(f.boardTheme,theme.studio,theme.curated);
  populate(f.pieceSet,window.academyStudioSets,{...window.academyStudioSets,...sets});
  const packs=Object.fromEntries(sound.studio.map(name=>[name,name]));
  populate(f.pack,packs,{...packs,...Object.fromEntries(sound.names.map(name=>[name,name]))});
  for(const id of ['move','capture','check','castle','promote','illegal','start','win','loss','draw'])
    f.cue.add(new Option(id[0].toUpperCase()+id.slice(1),id));
  const choose=(select,value)=>{
    select.value=value;
    if(!select.value)select.add(new Option("Current custom choice",value,true,true));
  };
  choose(f.boardTheme,cfg.theme);choose(f.pieceSet,current());
  f.pack.value=sound.pack();
  f.mute.checked=!settings.enabled;
  f.level.value=Math.round(settings.volume*100);
  const sample=dialog.querySelector('.sample233'),status=dialog.querySelector('small');
  const rack=dialog.querySelector('.packs234');
  for(const name of sound.studio){
    const row=document.createElement('div');
    row.dataset.pack=name;
    const pick=document.createElement('button');
    pick.type='button';
    pick.textContent=name;
    pick.onclick=()=>{f.pack.value=name;f.pack.onchange()};
    row.append(pick);
    for(const [cue,label] of Object.entries({move:'Move',capture:'Capture',check:'Check',mateWin:'Checkmate'})){
      const button=document.createElement('button');
      button.type='button';
      button.dataset.cue=cue;
      button.textContent=label;
      button.setAttribute('aria-label',name+' · '+label);
      button.onclick=()=>{
        sound.play(cue,sound.names.indexOf(name));
        status.textContent=name+' · '+label;
      };
      row.append(button);
    }
    rack.append(row);
  }
  function controls(){
    const silent=f.mute.checked||+f.level.value===0;
    f.preview.disabled=silent;
    for(const row of rack.children){
      row.firstChild.setAttribute('aria-pressed',row.dataset.pack===f.pack.value);
      row.querySelectorAll('[data-cue]').forEach(b=>b.disabled=silent);
    }
    status.textContent=silent?'Sound previews are off.':'';
  }
  let full=false;
  f.zoom.onclick=()=>{full=!full;paint()};
  function paint(){
    const rows=full?['rnbqkbnr','pppppppp','','','    P','','PPPP PPP','RNBQKBNR']:
      ['rqkb','pn  ','  NP','BKQR'];
    const size=rows.length;
    sample.classList.toggle('mini234',!full);
    f.zoom.textContent=full?'Piece close-up':'Full board';
    sample.replaceChildren();
    for(let i=0;i<size*size;i++){
      const square=document.createElement('span'),row=Math.floor(i/size),col=i%size;
      const file='abcdefgh'[col],rank=size-row;
      if(!col)square.dataset.rank=rank;
      if(row===size-1)square.dataset.file=file;
      const ix='KQRBNPkqrbnp'.indexOf(rows[row][col]||' ');
      square.className=(row+col)%2?'dark233':'light233';
      if((full?[36,52]:[7,11]).includes(i))square.classList.add('recent233');
      if(ix>=0){
        const svg=window.academyPiece(ix);
        if(full)square.append(svg);
        else{
          const tile=document.createElement('button');
          tile.type='button';
          const label=(ix<6?'White ':'Black ')+roles[ix%6]+' · '+file+rank;
          tile.setAttribute('aria-label',label);
          tile.onclick=()=>{
            sample.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
            tile.setAttribute('aria-pressed','true');
            status.textContent=label;
          };
          tile.append(svg);
          square.append(tile);
        }
      }
      sample.append(square);
    }
    controls();
  }
  function change(patch){
    if(window.saveAppearance233)window.saveAppearance233(patch);
    else{
      const value={...theme.read(),...patch};
      try{localStorage.setItem(theme.key,JSON.stringify(value))}catch{status.textContent="Storage unavailable."}
      document.body.dataset.pieceStyle=value.piece;
      theme.apply(value);
      window.refreshGround233();
    }
    paint();
  }
  f.boardTheme.onchange=()=>change({theme:f.boardTheme.value,boardChoice:'player'});
  f.pieceSet.onchange=()=>change({piece:f.pieceSet.value});
  f.pack.onchange=()=>{sound.setPack(f.pack.value);controls()};
  f.level.oninput=f.mute.onchange=()=>{
    sound.configure({enabled:!f.mute.checked,volume:+f.level.value/100});
    controls();
  };
  f.preview.onclick=()=>sound.play(f.cue.value,sound.names.indexOf(f.pack.value));
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  window.addEventListener('visit',()=>dialog.close(),{once:true,signal:closeSignal(dialog)});
  (document.querySelector('#mateDemo[open],#practice227[open]')||document.body).append(dialog);
  paint();
  dialog.showModal();
}
function closeSignal(dialog){
  const controller=new AbortController();
  dialog.addEventListener('close',()=>controller.abort(),{once:true});
  return controller.signal;
}
document.addEventListener('click',e=>{
  if(e.target.closest('[data-appearance233]') && !document.getElementById('appearance233'))openDrawer();
});
