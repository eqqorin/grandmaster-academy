// Private positional history. Search only games returned by the authenticated
// existing game-log projection; do not ask for another player's identifier.
import {Chess} from './assets/chess.mjs';
import {canonicalPosition} from './positions143.js';
import {isMatch} from './match-history97.js?v=97';
const key=fen=>fen.split(' ',4).join(' ');
export function findPersonalPosition(row,fen){
  if(!isMatch(row)||!['w','b'].includes(row.side)||!Array.isArray(row.moves)||!row.moves.length||row.moves.length>600)return null;
  const target=key(canonicalPosition(fen).fen),game=new Chess();
  for(let i=0;i<=row.moves.length;i++){
    if(key(game.fen())===target){
      const played=i<row.moves.length?game.move(row.moves[i]):null;
      return {row, move:played?.lan||'',san:played?.san||'',own:game.turn()!==row.side&&!!played,outcome:row.result==='1/2-1/2'?'draw':(row.result==='1-0')===(row.side==='w')?'win':'loss'};
    }
    if(i<row.moves.length)game.move(row.moves[i]);
  }
  return null;
}
export function personalTotals(matches,ownOnly=false){
  const grouped=new Map();
  for(const match of matches){
    if(!match.move||ownOnly&&!match.own)continue;
    const r=grouped.get(match.move)||{san:match.san,count:0,win:0,draw:0,loss:0};
    r.count++;r[match.outcome]++;grouped.set(match.move,r);
  }
  return [...grouped.values()].sort((a,b)=>b.count-a.count||a.san.localeCompare(b.san));
}
function add(p,tag,copy='',cls=''){const el=document.createElement(tag);el.textContent=copy;if(cls)el.className=cls;p.append(el);return el}
export function mountPersonal(host,{fen,allowed,review,load}){
  const panel=add(host,'section','','position143');
  add(panel,'strong','My games at this position');
  add(panel,'p','Find how you and your opponents continued from this board in your completed online games. Your game history remains private.');
  const note=add(panel,'small');note.setAttribute('role','status');
  const controls=add(panel,'div','','row140');
  const first=add(controls,'button','Load my games','primary');first.type='button';
  const only=add(controls,'button','My moves only');only.type='button';only.hidden=true;only.setAttribute('aria-pressed','false');
  const body=add(panel,'div','','continuations143');
  let own=false,closed=false,cursor=null,more=true,pages=0,skipped=0;
  const seen=new Set(),matches=[];
  const render=()=>{
    body.replaceChildren();
    const selected=own?matches.filter(g=>g.own):matches,t=personalTotals(matches,own);
    note.textContent=seen.size+' completed game'+(seen.size===1?'':'s')+' searched · '+selected.length+' reached this position'+(skipped?' · '+skipped+' record(s) unreadable':'')+(more?' · Older games may remain.':'');
    if(!selected.length){add(body,'p','No matches in the games loaded yet.');return}
    for(const m of t){const line=add(body,'div','','row140');add(line,'strong',m.san);add(line,'span',m.count+' game'+(m.count===1?'':'s')+' · '+m.win+' W / '+m.draw+' D / '+m.loss+' L')}
    const list=add(body,'details');add(list,'summary','Matching completed games');
    for(const g of selected){
      const b=add(list,'button',(g.row.opponent||'Former player')+' · '+g.outcome+' · '+(g.san||'final position'));
      b.type='button';b.onclick=async()=>{
        if(closed||!await allowed()||closed||!panel.isConnected)return;
        try{
          const game=new Chess();for(const m of g.row.moves)game.move(m);
          game.header('Result',g.row.result,'Event','Grandmaster Academy','White',g.row.side==='w'?'You':g.row.opponent||'Opponent','Black',g.row.side==='b'?'You':g.row.opponent||'Opponent');
          review(game.pgn(),g.row.side,g.row.rated===false?g.row.id:undefined);
        }catch{note.textContent='Could not reconstruct this saved game.'}
      };
    }
  };
  only.onclick=()=>{own=!own;only.setAttribute('aria-pressed',String(own));render()};
  first.onclick=async()=>{
    first.disabled=true;note.textContent='Searching your completed games…';
    try{
      if(!await allowed()||closed)throw Error('Finish online games first.');
      const fetchPage=load||(async args=>(await import('./gallery.js?v=123')).rpc('academy_game_log',args));
      const data=await fetchPage({before_time:cursor?.stamp||null,before_id:cursor?.id||null});
      if(closed||!panel.isConnected||!await allowed())return;
      if(!Array.isArray(data?.games)||data.games.length>40||typeof data.more!=='boolean')throw Error('Game history unavailable.');
      let i=0;
      for(const row of data.games){
        if(closed||!panel.isConnected)return;
        if(i++%5===0)await new Promise(resolve=>setTimeout(resolve,0));
        if(!isMatch(row)||seen.has(row.id))continue;
        seen.add(row.id);
        try{const found=findPersonalPosition(row,fen);if(found)matches.push(found)}catch{skipped++}
      }
      if(closed||!panel.isConnected||!await allowed())return;
      pages++;more=data.more;cursor=data.games.at(-1);
      if(more&&(!cursor?.id||!cursor.stamp))throw Error('Game history page incomplete.');
      only.hidden=false;render();first.textContent='Load older games';first.hidden=!more||pages>=5;
      if(more&&pages>=5)add(body,'small','This search is limited to the latest 200 games to keep the board responsive.');
    }catch(e){if(!closed)note.textContent=e.message==='Finish online games first.'?e.message:'Game history unavailable. Reconnect and try again.'}
    finally{if(!closed)first.disabled=false}
  };
  return ()=>{closed=true;matches.length=0;seen.clear()};
}
