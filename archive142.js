// The broadcast database has a separate CC BY-SA 4.0 license.
// No index or move data is requested until the player opens this search.
import {Chess} from './assets/chess.mjs';
import {masterStudy} from './masters141.js?v=142';
import {canonicalPosition,searchPosition,continuations,getTablebase,outcome,tablebasePosition} from './positions143.js';
export const modernCount=102000;
const base=new URL('./assets/masters142/',import.meta.url);
const fold=text=>String(text).normalize('NFD').replace(/[\u0300-\u036f’'.,]/g,'').toLowerCase();
const date=n=>String(n).replace(/(\d{4})(\d\d)(\d\d)/,'$1-$2-$3');
const result=n=>n===1?'1-0':n===-1?'0-1':'1/2-1/2';
const pageSize=10;
let pending;
let current={q:'',field:'all',color:'both',result:'',year:'',order:'newest',min:0,page:0};
async function data(file){
  const abort=new AbortController(),limit=setTimeout(()=>abort.abort(),35000);
  try{
    const r=await fetch(new URL(file,base),{signal:abort.signal,credentials:'omit',mode:'same-origin',redirect:'error'});
    if(!r.ok)throw Error('Unavailable');return await r.json();
  }finally{clearTimeout(limit)}
}
export function prepareIndex(d){
  if(d.version!==142||d.per!==1000||d.rows?.length!==modernCount)throw Error('Invalid game index');
  const players=d.players.map(fold),events=d.events.map(fold),openings=d.openings.map(fold);
  const years=[...new Set(d.rows.map(r=>Math.floor(r[2]/10000)))].sort((a,b)=>b-a);
  return {d,players,events,openings,years};
}
function getIndex(){
  return pending??=data('index.json').then(prepareIndex).catch(e=>{pending=null;throw e});
}
const parts=new Map();
async function loadGame(d,i){
  const k=Math.floor(i/d.per);
  if(!parts.has(k)){
    if(parts.size>=4)parts.delete(parts.keys().next().value);
    parts.set(k,data('games-'+k+'.json').catch(e=>{parts.delete(k);throw e}));
  }
  return describeGame(d,i,(await parts.get(k))[i%d.per]);
}
export function searchGames({d,players,events,openings},filter={}){
  const {q='',field='all',color='both',result='',year='',min=0,order='newest'}=filter;
  const terms=fold(q).trim().split(/\s+/).filter(Boolean);
  const found=[];
  for(let i=0;i<d.rows.length;i++){
    const [w,b,day,wr,br,res,o,eco,event]=d.rows[i];
    if(year&&Math.floor(day/10000)!==+year||result!==''&&+result!==res||Math.min(wr,br)<+min)continue;
    if(terms.length&&!terms.every(t=>{
      const player=color!=='black'&&players[w].includes(t)||color!=='white'&&players[b].includes(t);
      if(field==='player')return player;
      if(field==='event')return events[event].includes(t);
      const opening=openings[o].includes(t)||eco.toLowerCase()===t;
      if(field==='opening')return opening;
      return player||events[event].includes(t)||opening||String(day).startsWith(t);
    }))continue;
    found.push(i);
  }
  const rows=d.rows;
  const cmp={newest:(a,b)=>b[2]-a[2],oldest:(a,b)=>a[2]-b[2],strength:(a,b)=>b[3]+b[4]-a[3]-a[4],short:(a,b)=>a[9]-b[9]}[order];
  return found.sort((a,b)=>cmp(rows[a],rows[b])||a-b);
}
export function describeGame(d,id,record){
  const [w,b,day,wr,br,res,o,eco,e,len]=d.rows[id];
  const white=d.players[w],black=d.players[b],event=d.events[e],opening=d.openings[o];
  const title=(white+' vs '+black+' · '+date(day)).slice(0,120);
  const game={title,white,black,wr,br,event,date:date(day),result:res,opening,eco,len};
  if(record){
    const [score,round,wt,bt]=record;
    const line=score.split(' ');
    if(line.length!==len)throw Error('Incomplete score');
    Object.assign(game,{round,wt,bt,line});
  }
  return game;
}
export function historyAtPosition(line,fen){
  const g=new Chess(),target=canonicalPosition(fen).fen.split(' ',4).join(' ');
  for(let i=0;i<=line.length;i++){
    if(g.fen().split(' ',4).join(' ')===target)return {index:0,history:line.slice(0,i)};
    if(i<line.length)g.move(line[i]);
  }
  throw Error('The selected position could not be verified in this game.');
}
export function replay(game){
  const doc=masterStudy(game);
  const root=doc.chapters[0].root;
  root.note=game.event+(game.round?' · Round '+game.round:'')+'\n'+root.note+
    '\nScore adapted from Lichess broadcasts · CC BY-SA 4.0 · database.lichess.org/broadcast/';
  return doc;
}
export function toPgn(g){
  const tags={Event:g.event,Site:'https://database.lichess.org/broadcast/',Date:g.date.replaceAll('-','.'),Round:g.round||'?',
    White:g.white,Black:g.black,Result:result(g.result),WhiteElo:g.wr,BlackElo:g.br,WhiteTitle:g.wt,BlackTitle:g.bt,
    ECO:g.eco,Opening:g.opening,Source:'Lichess broadcast contributors and tournament organizers, adapted by Grandmaster Academy',License:'https://creativecommons.org/licenses/by-sa/4.0/'};
  return Object.entries(tags).filter(([,v])=>v).map(([k,v])=>'['+k+' "'+String(v).replace(/["\\]/g,'\\$&')+'"]').join('\n')+
    '\n\n'+g.line.map((m,i)=>(i%2?'':(i/2+1)+'. ')+m).join(' ')+' '+tags.Result+'\n';
}
function download(g,id){
  const url=URL.createObjectURL(new Blob([toPgn(g)],{type:'application/x-chess-pgn;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='Academy-'+g.date+'-'+id+'.pgn';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function add(p,tag,text='',cls=''){
  const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;p.append(n);return n;
}
function button(p,name,action,cls=''){
  const b=add(p,'button',name,cls);b.type='button';b.onclick=action;return b;
}
export function mountModern(host,{view,create,initialFen='',allowed=async()=>!window.inMatch}){
  const box=add(host,'section','','modern142 panel141');
  const heading=add(box,'div','','row140');
  add(heading,'strong','Modern master games','heading141');
  add(heading,'small',modernCount.toLocaleString('en-US')+' games');
  const about=add(box,'p','Search recent tournament games, predict a player’s moves or save a study. Every game includes a GM, IM or WGM and both players are rated at least 2000.');
  const load=button(add(box,'div','','row140'),'Search modern games',open,'primary');
  const message=add(box,'small');message.setAttribute('role','status');
  const content=add(box,'div');
  const credit=add(box,'details');
  add(credit,'summary','Data and licensing');
  add(credit,'p','Scores from Lichess broadcast contributors and tournament organizers. We filtered, deduplicated and reformatted the data. The adapted database is shared under the same license. Prediction notes are generated by the Academy.');
  for(const [url,name] of [['https://database.lichess.org/broadcast/','Lichess broadcasts'],['https://creativecommons.org/licenses/by-sa/4.0/','CC BY-SA 4.0'],[new URL('sources.json',base).href,'Source files']]){
    const link=add(credit,'a',name);link.href=url;link.target='_blank';link.rel='noopener noreferrer';
  }
  async function open(){
    load.disabled=true;message.textContent='Loading search index…';
    try{
      if(!await allowed())throw Error('Finish online games first.');
      const index=await getIndex();
      if(!host.isConnected)return;
      load.remove();message.textContent='';
      about.textContent=index.years.at(-1)+'–'+index.years[0]+' · '+index.d.players.length.toLocaleString('en-US')+' players · Scores load when you select a game.';
      browse(index);
    }catch(e){load.disabled=false;message.textContent=e.message==='Finish online games first.'?e.message:'The game index could not load. Check your connection and try again.'}
  }
  function browse(index){
    const {d}=index;
    const position=add(content,'section','','position143');
    add(position,'strong','Find games from a position');
    add(position,'p','View real continuations and outcomes from the Academy tournament archive. Results include transpositions and count each game once.');
    const line=add(position,'form','','row140');
    const fen=add(line,'input');fen.value=initialFen;fen.maxLength=120;fen.placeholder='Paste FEN, or use starting position';fen.setAttribute('aria-label','Position FEN');
    const lookup=add(line,'button','Find position','primary');lookup.type='submit';
    const clear=button(line,'Clear position',()=>{++posRun;lookup.disabled=false;fen.value='';matches=null;move='';posMessage.textContent='';reset()});
    const posMessage=add(position,'small');posMessage.setAttribute('role','status');
    const stats=add(position,'div','','continuations143');
    let matches=null,move='',posRun=0;
    async function find(){
      const job=++posRun;
      lookup.disabled=true;matches=null;move='';reset();
      posMessage.textContent='Loading position index…';
      try{
        if(!await allowed())throw Error('Finish online games first.');
        const value=fen.value.trim()||'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
        const canonical=canonicalPosition(value).fen;
        const records=await searchPosition(canonical);
        if(!box.isConnected||job!==posRun)return;
        if(!await allowed())throw Error('Finish online games first.');
        if(!box.isConnected||job!==posRun)return;
        fen.value=canonical;matches=records;posMessage.textContent=records.length.toLocaleString('en-US')+' distinct games in the archive contain this position.';
        reset();
      }catch(e){if(box.isConnected&&job===posRun)posMessage.textContent=e.message||'Position search unavailable. Try again.'}
      finally{if(job===posRun)lookup.disabled=false}
    }
    line.onsubmit=e=>{e.preventDefault();find()};
    fen.oninput=()=>{++posRun;lookup.disabled=false;if(matches){matches=null;move='';reset()}posMessage.textContent='Find position to apply this FEN.'};
    const inputs=add(content,'div','','row140');
    const query=add(inputs,'input');query.type='search';query.value=current.q;query.maxLength=80;
    query.placeholder='Player, opening, ECO or tournament';query.setAttribute('aria-label','Search modern master games');
    const selects=add(content,'div','','row140');
    const fields={};
    function choices(key,label,pairs){
      const s=add(selects,'select');fields[key]=s;s.setAttribute('aria-label',label);
      for(const [value,name] of pairs)s.add(new Option(name,value));
      s.value=current[key];s.onchange=()=>{current[key]=s.value;reset()};
    }
    choices('field','Search in',[['all','All fields'],['player','Player name'],['event','Tournament'],['opening','Opening or ECO']]);
    choices('color','Player color',[['both','Either color'],['white','White'],['black','Black']]);
    choices('year','Tournament year',[['','All years'],...index.years.map(y=>[y,y])]);
    choices('result','Game outcome',[['','All results'],['1','White wins'],['-1','Black wins'],['0','Draws']]);
    choices('min','Minimum rating',[[0,'All ratings'],[2300,'Both 2300+'],[2500,'Both 2500+'],[2700,'Both 2700+']]);
    choices('order','Sort modern games',[['newest','Newest'],['oldest','Oldest'],['strength','Highest rated'],['short','Shortest']]);
    const bar=add(content,'div','','row140');
    const count=add(bar,'small');count.setAttribute('role','status');
    const previous=button(bar,'Previous games',()=>{current.page--;render()});
    const next=button(bar,'More games',()=>{current.page++;render()});
    button(inputs,'Reset',()=>{
      query.value='';current={q:'',field:'all',color:'both',result:'',year:'',order:'newest',min:0,page:0};
      for(const k in fields)fields[k].value=current[k];
      reset();
    });
    const list=add(content,'div','','matches142');
    let found,timer,run=0;
    function reset(){
      current.page=0;
      const candidates=searchGames(index,current);
      if(matches===null){stats.replaceChildren();found=candidates;}
      else{
        const map=new Map(matches.map(r=>[r.id,r]));
        const rows=candidates.filter(id=>map.has(id));
        const totals=continuations(matches,d.rows,rows);
        stats.replaceChildren();add(stats,'strong','Continuations in '+rows.length.toLocaleString('en-US')+' filtered games');
        if(totals.length){
          const controls=add(stats,'div','','row140');
          const all=button(controls,'All moves',()=>{move='';reset()});all.setAttribute('aria-pressed',String(!move));
          const table=add(stats,'div','','positionRows143');
          for(const r of totals){
            const item=add(table,'div','','row140');
            const pick=button(item,r.san,()=>{move=move===r.move?'':r.move;reset()});pick.setAttribute('aria-pressed',String(move===r.move));
            add(item,'span',r.total.toLocaleString('en-US')+' games');
            add(item,'small','White '+r.white+' · Draw '+r.draw+' · Black '+r.black);
          }
        }else add(stats,'small','No recorded continuations match these filters.');
        found=move?rows.filter(id=>map.get(id).move===move):rows;
      }
      render();
    }
    query.oninput=()=>{
      clearTimeout(timer);current.q=query.value;
      timer=setTimeout(()=>{if(box.isConnected)reset()},180);
    };
    function render(){
      run++;list.replaceChildren();
      const start=current.page*pageSize;
      previous.disabled=!start;next.disabled=start+pageSize>=found.length;
      count.textContent=found.length?(start+1)+'–'+Math.min(start+pageSize,found.length)+' of '+found.length.toLocaleString('en-US'):'No matching games. Clear a filter to see more.';
      for(const id of found.slice(start,start+pageSize)){
        const g=describeGame(d,id),article=add(list,'article');
        const copy=add(article,'div');
        add(copy,'small',g.date+' · '+g.event);
        add(copy,'strong',g.white+' ('+g.wr+') vs '+g.black+' ('+g.br+')');
        add(copy,'small',g.eco+' · '+g.opening+' · '+Math.ceil(g.len/2)+' moves · '+result(g.result));
        const actions=add(article,'div','','row140');
        const note=add(article,'small');note.setAttribute('role','status');
        async function launch(mode){
          const job=++run;note.textContent='Loading score…';
          try{
            if(!await allowed())throw Error('Finish online games first.');
            const game=await loadGame(d,id);
            if(!box.isConnected||job!==run||window.inMatch||!await allowed())return;
            if(!box.isConnected||job!==run||window.inMatch)return;
            const path=matches===null?undefined:historyAtPosition(game.line,fen.value);
            if(mode==='pgn')download(game,id);
            else if(mode==='copy')create(replay(game),path);
            else view(replay(game),mode==='predict',path);
          }catch{note.textContent='Could not open the score. Reconnect and try again.';return}
          finally{if(note.textContent==='Loading score…')note.textContent=''}
        }
        for(const [mode,label] of [['replay','Replay'],['predict','Predict'],['copy','Save study'],['pgn','PGN']]){
          const b=button(actions,label,()=>launch(mode),mode==='replay'?'primary':'');
          b.setAttribute('aria-label',label+' · '+g.title);
        }
      }
    }
    found=searchGames(index,current);if(current.page*pageSize>=found.length)current.page=0;
    render();
    if(initialFen)find();
  }
  if(pending||initialFen)open();
}

export function mountEndgame(host,{fen,allowed=async()=>!window.inMatch}){
  const section=add(host,'section','','position143');
  add(section,'strong','Endgame tablebase');
  try{tablebasePosition(fen)}catch(e){add(section,'small',e.message);return ()=>{}}
  add(section,'p','Check the theoretical outcome and every legal move for this position. The free Lichess tablebase service receives the board FEN and your connection’s IP address, not your Academy account token.');
  const note=add(section,'small');note.setAttribute('role','status');
  const result=add(section,'div','','continuations143');
  let abort,closed=false;
  const check=button(section,'Check tablebase',async()=>{
    check.disabled=true;note.textContent='Checking tablebase…';result.replaceChildren();
    abort?.abort();abort=new AbortController();
    try{
      if(!await allowed())throw Error('Finish online games first.');
      if(closed||!section.isConnected)return;
      const data=await getTablebase(fen,{signal:abort.signal});
      if(closed||!section.isConnected||!await allowed())return;
      if(closed||!section.isConnected)return;
      note.textContent='Outcome for side to move: '+outcome[data.category]+'.'+(data.claim?' The 50-move rule may allow a draw claim.':'');
      add(result,'small','Each move is shown from your side’s perspective. DTZ describes distance to the next zeroing move or mate (may be rounded).');
      for(const m of data.moves){
        const row=add(result,'div','','row140');
        add(row,'strong',m.san);add(row,'span',outcome[m.category]);
        if(m.dtz!==null)add(row,'small','DTZ '+m.dtz);
      }
    }catch(e){if(!closed&&section.isConnected)note.textContent=e.message==='Finish online games first.'?e.message:'Tablebase unavailable. Reconnect and try again.'}
    finally{if(!closed)check.disabled=false}
  },'primary');
  return ()=>{closed=true;abort?.abort()};
}
