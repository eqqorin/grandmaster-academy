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
function describe(t){
  const name=t.getAttribute('aria-label')||'';
  const short=name.match(/^[a-h][1-8] ([wb]) ([pnbrqk])$/);
  const description=short?(short[1]==='w'?'White ':'Black ')+pieces[short[2]]:name===t.dataset.square?'Empty square':null;
  if(description){if(t.getAttribute('aria-description')!==description)t.setAttribute('aria-description',description);}
  else if(t.hasAttribute('aria-description'))t.removeAttribute('aria-description');
}
export function installBoardAccessibility(doc=document,Observer=MutationObserver){
  const states=new WeakMap();let lastBoard=null,keyboard=true;
  function boardOf(node){
    const root=node?.closest?.(SELECTOR);
    return root&&node.closest(cellSelector)?.parentElement===root?root:null;
  }
  function refresh(root,restore=false){
    if(!root?.isConnected)return;
    const tiles=boardTiles(root);if(!tiles.length)return;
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
    if(!tiles[next]?.disabled)tiles[next]?.focus({preventScroll:true});
  }
  doc.addEventListener('focusin',focusin);
  doc.addEventListener('pointerdown',pointerdown,true);
  doc.addEventListener('keydown',keydown,true);
  for(const root of doc.querySelectorAll(SELECTOR))refresh(root);
  const observer=new Observer(records=>{
    const roots=new Set();
    for(const r of records){
      const target=r.target;
      if(r.type==='attributes'){if(target.matches(cellSelector)&&target.parentElement?.hasAttribute('data-keyboard144'))describe(target);continue}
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
  });
  observer.observe(doc.body,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-label']});
  return ()=>{observer.disconnect();doc.removeEventListener('focusin',focusin);doc.removeEventListener('pointerdown',pointerdown,true);doc.removeEventListener('keydown',keydown,true)};
}
if(typeof document!=='undefined'&&document.body&&typeof MutationObserver!=='undefined')installBoardAccessibility();
