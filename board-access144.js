// A roving tab stop lets a player enter a board once, navigate its visual
// orientation with arrows, and use native Enter/Space activation. It never
// submits a move itself or accesses an engine or network.
export function nextBoardIndex(i,key,ctrl=false){
  if(!Number.isInteger(i)||i<0||i>63)return null;
  switch(key){
    case 'ArrowLeft':return ctrl?null:i%8?i-1:i;
    case 'ArrowRight':return ctrl?null:i%8<7?i+1:i;
    case 'ArrowUp':return ctrl?null:i>=8?i-8:i;
    case 'ArrowDown':return ctrl?null:i<56?i+8:i;
    case 'Home':return ctrl?0:i-i%8;
    case 'End':return ctrl?63:i-i%8+7;
    default:return null;
  }
}
const SELECTOR='.board,.dailyPuzzle121,.c14-board';
const cellSelector='button[data-square]';
const code=/^[a-h][1-8]$/;
const pieces={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
export function boardTiles(root){
  if(!root||root.matches('[role="img"],[role="button"]'))return [];
  const tiles=Array.from(root.children).filter(x=>x.matches(cellSelector)&&code.test(x.dataset.square||''));
  if(tiles.length!==64||new Set(tiles.map(x=>x.dataset.square)).size!==64)return [];
  return tiles;
}

// Position reader uses only the labels of the player's existing board tiles.
// No engine, legal move generation, network, or hidden state is consulted.
const readerSelector='#liveBoard,#aboard,#board,#studyBoard,#ctboard,#rushBoard,#board66,#board67,#customBoard119,#duelBoard113,.st-board,.c14-board,.dailyPuzzle121';
const pieceOrder=['king','queen','rook','bishop','knight','pawn'];
const readerKey='gm-board-reader152';
export function squareContent(square,label){
  if(!code.test(square)||typeof label!=='string')return null;
  const value=label.trim().toLowerCase().replace(/\s+/g,' ');
  if(value===square||value===square+' empty'||value===square+' empty square')return {square,empty:true};
  const full=value.match(/^([a-h][1-8]) (white|black) (king|queen|rook|bishop|knight|pawn)$/);
  if(full&&full[1]===square)return {square,color:full[2],piece:full[3]};
  const short=value.match(/^([a-h][1-8]) ([wb]) ([pnbrqk])$/);
  if(short&&short[1]===square)return {square,color:short[2]==='w'?'white':'black',piece:pieces[short[3]]};
  return null;
}
export function positionReadout(entries){
  if(!Array.isArray(entries)||entries.length!==64)return null;
  const values=entries.map(e=>squareContent(e?.square,e?.label));
  if(values.some(v=>!v)||new Set(values.map(v=>v.square)).size!==64)return null;
  const rows=['white','black'].map(color=>{
    const groups=pieceOrder.map(piece=>{
      const squares=values.filter(v=>v.color===color&&v.piece===piece).map(v=>v.square).sort();
      return !squares.length?'':piece+(squares.length===1?'':'s')+' '+squares.join(', ');
    }).filter(Boolean);
    return color[0].toUpperCase()+color.slice(1)+': '+(groups.join('; ')||'no visible pieces')+'.';
  });
  return {white:rows[0],black:rows[1],signature:values.map(v=>v.square+':'+(v.empty?'empty':v.color+' '+v.piece)).sort().join('|')};
}
function setting(doc){
  try{return doc.defaultView?.localStorage.getItem(readerKey)==='1'}catch{return false}
}
function element(doc,parent,tag,text=''){
  const node=doc.createElement(tag);node.textContent=text;parent.append(node);return node;
}

// Report only states already drawn on the existing square. Never compute
// moves or expose the engine's knowledge; blindfold mode suppresses the hints.
export function squareDescription(square,name,classes,blind=false){
  const short=name.match(/^[a-h][1-8] ([wb]) ([pnbrqk])$/);
  const text=[];
  if(short)text.push((short[1]==='w'?'White ':'Black ')+pieces[short[2]]);
  else if(name===square)text.push('Empty square');
  if(!blind){
    if(classes.includes('selected')||classes.includes('chosen'))text.push('Selected square');
    if(classes.includes('legal')||classes.includes('st-legal')||classes.includes('c14-target')||classes.includes('target'))text.push('Legal move target');
    if(classes.includes('last'))text.push('Last move square');
  }
  return text.join('. ');
}
function describe(t){
  const root=t.parentElement,blind=root?.id==='aboard'&&t.ownerDocument.body.classList.contains('blind84');
  const description=squareDescription(t.dataset.square,t.getAttribute('aria-label')||'',Array.from(t.classList),blind);
  if(description){if(t.getAttribute('aria-description')!==description)t.setAttribute('aria-description',description);}
  else if(t.hasAttribute('aria-description'))t.removeAttribute('aria-description');
}
export function installBoardAccessibility(doc=document,Observer=MutationObserver){
  const states=new WeakMap(),readers=new Map();let lastBoard=null,keyboard=true,enabled=setting(doc),spoken=null;
  const win=doc.defaultView||globalThis;
  const checkbox=(win.academyViews ?? doc).getElementById('boardReader152');
  if(checkbox)checkbox.checked=enabled;
  function stopVoice(root){
    if(!spoken||root&&spoken.root!==root)return;
    spoken=null;try{win.speechSynthesis?.cancel()}catch{}
  }
  function visible(root){
    return root.isConnected&&root.getClientRects().length>0&&!root.closest('[hidden],.hidden,[inert]')&&
      (!doc.querySelector('dialog[open]')||doc.querySelector('dialog[open]').contains(root));
  }
  // A keyboard or reader-driven focus must be discoverable on a narrow,
  // scrolled or zoomed viewport. Passive board redraws still never scroll.
  function focusSquare(tile){
    tile.focus({preventScroll:true});
    const r=tile.getBoundingClientRect(),v=win.visualViewport;
    const left=v?.offsetLeft??0, top=v?.offsetTop??0;
    const right=left+(v?.width??win.innerWidth),bottom=top+(v?.height??win.innerHeight);
    if(r.left<left||r.right>right||r.top<top||r.bottom>bottom)
      tile.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  }
  function snapshot(root){
    if(!visible(root)||root.getAttribute('aria-disabled')==='true'||root.id==='aboard'&&doc.body.classList.contains('blind84'))return null;
    return positionReadout(boardTiles(root).map(t=>({square:t.dataset.square,label:t.getAttribute('aria-label')||''})));
  }
  function removeReader(root){
    const r=readers.get(root);if(!r)return;
    stopVoice(root);r.panel.remove();readers.delete(root);
  }
  function addReader(root){
    if(!enabled||!root.matches(readerSelector)||readers.has(root)||!root.parentElement)return;
    // The Study editor replaces its whole board on a committed move. Keep
    // the same open reader within that editor, but never carry old piece data.
    const slot=root.id|| (root.matches('.st-board')?root.closest('#edit140'):null);
    let priorOpen=false,priorSnapshot=false;
    if(slot)for(const [old,record] of readers){
      if(old!==root&&record.slot===slot&&!old.isConnected){
        priorOpen=record.panel.open;priorSnapshot=!!record.signature;
        removeReader(old);break;
      }
    }
    const panel=doc.createElement('details');panel.className='board-reader152';
    root.insertAdjacentElement('afterend',panel);
    element(doc,panel,'summary','Accessible board controls');
    const form=element(doc,panel,'form');form.className='reader152-form';
    const label=element(doc,form,'label','Go to square');
    const input=element(doc,label,'input');input.type='text';input.maxLength=2;input.placeholder='e4';
    input.autocomplete='off';input.autocapitalize='none';input.spellcheck=false;
    input.setAttribute('aria-label','Board square, for example e4');
    const go=element(doc,form,'button','Focus square');go.type='submit';
    const help=element(doc,panel,'small','Enter a square to focus it. Press Enter or Space on the square to select or move. No move is played by this form.');
    const actions=element(doc,panel,'div');actions.className='reader152-actions';
    const read=element(doc,actions,'button','Read position');read.type='button';
    const speak=element(doc,actions,'button','Speak position');speak.type='button';
    speak.hidden=!(typeof win.SpeechSynthesisUtterance==='function'&&win.speechSynthesis);
    const output=element(doc,panel,'div');output.className='reader152-output';
    output.setAttribute('role','status');output.setAttribute('aria-live','polite');output.setAttribute('aria-atomic','true');
    const r={panel,output,signature:null,slot};readers.set(root,r);
    if(priorOpen){panel.open=true;if(priorSnapshot)output.textContent='Position changed. Read the board again.';}
    const tell=msg=>{output.replaceChildren();output.textContent=msg;};
    form.onsubmit=e=>{
      e.preventDefault();
      stopVoice(root);
      if(!visible(root)||root.getAttribute('aria-disabled')==='true'){tell('The active board is unavailable. Try again when the position is confirmed.');input.focus();return;}
      const square=input.value.trim().toLowerCase(),tile=boardTiles(root).find(t=>t.dataset.square===square&&!t.disabled);
      if(!tile){tell('Enter a square from a1 to h8 on the active board.');input.focus();return}
      input.value='';output.textContent='';r.signature=null;focusSquare(tile);
    };
    function show(speech){
      const data=snapshot(root);
      stopVoice(root);
      if(!data){r.signature=null;tell(root.id==='aboard'&&doc.body.classList.contains('blind84')?
        'Position reading is disabled during blindfold practice.':'Position reading is unavailable for this board.');return}
      r.signature=data.signature;output.replaceChildren();
      element(doc,output,'p',data.white);element(doc,output,'p',data.black);
      if(speech){
        // Never capture the microphone or use a remote language model. Speech
        // is optional and only the user's rendered square labels are spoken.
        try{
          if(win.speechSynthesis.speaking||win.speechSynthesis.pending){element(doc,output,'small','Speech is busy. Try again.');return}
          const voice=win.speechSynthesis.getVoices().find(v=>v.localService&&/^en(?:-|$)/i.test(v.lang));
          if(!voice){element(doc,output,'small','No local English voice is available. Your screen reader can read the position.');return}
          const utterance=new win.SpeechSynthesisUtterance(data.white+' '+data.black);
          utterance.voice=voice;utterance.lang=voice.lang;
          spoken={root,utterance};utterance.onend=utterance.onerror=()=>{if(spoken?.utterance===utterance)spoken=null};
          win.speechSynthesis.speak(utterance);
        }catch{spoken=null;element(doc,output,'small','Spoken output is unavailable.')}
      }
    }
    read.onclick=()=>show(false);speak.onclick=()=>show(true);
    panel.ontoggle=()=>{if(!panel.open){stopVoice(root);r.signature=null;output.replaceChildren()}};
  }
  function invalidate(root){
    const r=readers.get(root);if(!r?.signature)return;
    const next=snapshot(root);
    if(next?.signature===r.signature)return;
    stopVoice(root);r.signature=null;r.output.textContent='Position changed. Read the board again.';
  }
  function toggle(){
    enabled=!!checkbox?.checked;
    try{win.localStorage.setItem(readerKey,enabled?'1':'0')}catch{}
    if(enabled){for(const root of doc.querySelectorAll(SELECTOR))refresh(root)}
    else for(const root of [...readers.keys()])removeReader(root);
  }
  checkbox?.addEventListener('change',toggle);
  function visibility(){if(doc.hidden)stopVoice()}
  function visit(){stopVoice();for(const root of readers.keys())invalidate(root)}
  doc.addEventListener('visibilitychange',visibility);
  win.addEventListener?.('visit',visit);
  function boardOf(node){
    const root=node?.closest?.(SELECTOR);
    return root&&node.closest(cellSelector)?.parentElement===root?root:null;
  }
  function refresh(root,restore=false){
    if(!root?.isConnected)return;
    const tiles=boardTiles(root);
    // An editor redraw may synchronously restore focus before all 64 tiles
    // have been appended. Only the settled mutation observer may remove a reader.
    if(!tiles.length){if(restore)removeReader(root);return;}
    addReader(root);invalidate(root);
    let state=states.get(root);
    if(!state){state={square:'',element:null};states.set(root,state)}
    const active=doc.activeElement;
    const previous=tiles.find(t=>t===active)||tiles.find(t=>t.dataset.square===state.square&&!t.disabled)||
      tiles.find(t=>t.dataset.square===(tiles[0].dataset.square==='a8'?'e2':'e7')&&!t.disabled)||tiles.find(t=>!t.disabled);
    if(!previous)return;
    for(const t of tiles){
      const index=t===previous?'0':'-1';
      if(t.getAttribute('tabindex')!==index)t.setAttribute('tabindex',index);
      describe(t);
    }
    if(!root.hasAttribute('data-keyboard144')){
      root.setAttribute('data-keyboard144','');
      if(!root.hasAttribute('role'))root.setAttribute('role','group');
      if(!root.hasAttribute('aria-label'))root.setAttribute('aria-label','Interactive chess board');
      root.setAttribute('aria-description','Use arrow keys to navigate squares. Press Enter or Space to select or move. Tab leaves the board.');
    }
    const old=state.element;state.square=previous.dataset.square;state.element=previous;
    // Preserve keyboard focus when a puzzle or study redraws all 64 buttons.
    // Never focus a board on a pointer action, after leaving it, or when a
    // promotion dialog or another input already owns focus.
    if(restore&&keyboard&&lastBoard===root&&old&&!old.isConnected&&
      (active===doc.body||active===doc.documentElement)&&root.getClientRects().length&&!root.closest('[hidden],.hidden,[inert]')){
      const modal=doc.querySelector('dialog[open]');
      if(!modal||modal.contains(root))previous.focus({preventScroll:true});
    }
  }
  function focusin(e){
    const root=boardOf(e.target);lastBoard=root;
    if(root)refresh(root);
  }
  function pointerdown(e){
    keyboard=false;lastBoard=boardOf(e.target);
  }
  function keydown(e){
    if(e.altKey||e.metaKey)return;
    keyboard=true;
    const root=boardOf(e.target);
    if(!root)return;
    const tiles=boardTiles(root),cell=e.target.closest(cellSelector);
    const i=tiles.indexOf(cell),next=nextBoardIndex(i,e.key,e.ctrlKey);
    if(next===null)return;
    e.preventDefault();e.stopPropagation();
    if(tiles[next]&&!tiles[next].disabled)focusSquare(tiles[next]);
  }
  doc.addEventListener('focusin',focusin);
  doc.addEventListener('pointerdown',pointerdown,true);
  doc.addEventListener('keydown',keydown,true);
  for(const root of doc.querySelectorAll(SELECTOR))refresh(root);
  const observer=new Observer(records=>{
    const roots=new Set(),changed=new Set();
    for(const r of records){
      const target=r.target;
      if(r.type==='attributes'){
        if(target.matches(cellSelector)&&target.parentElement?.hasAttribute('data-keyboard144')){describe(target);if(readers.has(target.parentElement))changed.add(target.parentElement)}
        else {
          if(readers.has(target))changed.add(target);
          // A board can become hidden/inert or be covered by a new dialog
          // without changing any square. Expire previously read/speaking data.
          if(r.attributeName==='open'||r.attributeName==='hidden'||r.attributeName==='inert'||r.attributeName==='class'){
            if(r.attributeName==='class'&&target===doc.body){
              const practice=doc.getElementById('aboard');
              if(practice)for(const tile of boardTiles(practice))describe(tile);
            }
            for(const root of readers.keys())if(r.attributeName==='open'||target.contains(root))changed.add(root);
          }
        }
        continue;
      }
      if(target.nodeType===1&&target.matches(SELECTOR)){roots.add(target);continue}
      // Most live-board updates touch only the piece inside an existing tile.
      // Do not rescan the board for those mutations.
      if(target.nodeType===1&&target.closest(cellSelector))continue;
      for(const node of r.addedNodes){
        if(node.nodeType!==1)continue;
        if(node.matches(SELECTOR))roots.add(node);
        for(const root of node.querySelectorAll(SELECTOR))roots.add(root);
      }
    }
    for(const root of roots)refresh(root,true);
    for(const root of changed)invalidate(root);
    for(const root of readers.keys())if(!root.isConnected||!readers.get(root).panel.isConnected)removeReader(root);
  });
  observer.observe(doc.body,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-label','aria-disabled','class','hidden','inert','open']});
  return ()=>{observer.disconnect();doc.removeEventListener('focusin',focusin);doc.removeEventListener('pointerdown',pointerdown,true);doc.removeEventListener('keydown',keydown,true);doc.removeEventListener('visibilitychange',visibility);win.removeEventListener?.('visit',visit);checkbox?.removeEventListener('change',toggle);for(const root of [...readers.keys()])removeReader(root);stopVoice()};
}
if(typeof document!=='undefined'&&document.body&&typeof MutationObserver!=='undefined')installBoardAccessibility();
