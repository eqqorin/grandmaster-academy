import {Chess} from './assets/chess.mjs';
import {personalOnly} from './notebooks140.js';

const initial=new Chess().fen();
const array=x=>Array.isArray(x)?x:[];
const count=n=>Number.isSafeInteger(n)&&n>=0;
const pct=n=>Number.isFinite(n)&&n>=0&&n<=100;
const rate=(n,d)=>d?Math.round(1000*n/d)/10:null;
const display=(n,unit='%')=>n==null?'—':n+unit;
const clocks=['Bullet','Blitz','Rapid','Classical','Daily'];
const skills=[['check','Checks'],['capture','Captures'],['mate','Mate in one']];
const book=[
  ['e2e4 e7e5','Open game'],['d2d4 d7d5','Queen’s pawn game'],['e2e4 c7c5','Sicilian Defense'],
  ['e2e4 e7e6','French Defense'],['e2e4 c7c6','Caro-Kann Defense'],['e2e4 d7d5','Scandinavian Defense'],
  ['d2d4 g8f6','Indian Game'],['c2c4','English Opening'],['g1f3','Knight opening']
].map(([moves,name])=>({line:moves.split(' '),name}));

// Match a complete Academy line, otherwise use a broader family or the
// game's first moves. Keep custom FENs separate even if a move looks familiar.
export function openingLabel(record,catalog=[]){
  if(record.start!==initial)return 'Custom position';
  const moves=record.moves.trim().split(/\s+/,24);
  let n=0,name='';
  for(const x of [...array(catalog),...book]){
    if(x?.name&&Array.isArray(x.line)&&x.line.length>n&&x.line.every((m,i)=>moves[i]===m)){
      n=x.line.length;name=x.name;
    }
  }
  if(name)return name;
  try{
    const g=new Chess();
    return '1. '+moves.slice(0,2).map(m=>g.move(m).san).join(' ');
  }catch{return 'Other opening'}
}

export function reviewRows(records,day,catalog){
  const seen=new Set(),rows=[];
  const safe=array(records).filter(r=>r&&typeof r.source==='string'&&r.source&&
    typeof r.moves==='string'&&r.moves.trim()&&typeof r.start==='string'&&
    ['w','b'].includes(r.side)&&count(r.day)&&r.day<=day&&count(r.all?.n)&&r.all.n>0&&
    pct(r.all.score)&&count(r.blunders)&&r.blunders<=r.all.n);
  for(const r of personalOnly(safe,safe)){
    if(seen.has(r.source))continue;
    seen.add(r.source);
    const result=r.result==='1/2-1/2'?'D':['1-0','0-1'].includes(r.result)?
      ((r.result==='1-0')===(r.side==='w')?'W':'L'):'?';
    rows.push({r,result,name:openingLabel(r,catalog)});
  }
  return rows.sort((a,b)=>b.r.day-a.r.day).slice(0,80);
}

export function summarizeRows(rows){
  const results={W:0,D:0,L:0,'?':0},tactics={};
  for(const [k] of skills)tactics[k]={available:0,missed:0};
  let moves=0,losses=0,total=0;
  const phases={opening:[0,0],endgame:[0,0]};
  for(const {r,result} of rows){
    results[result]++;
    moves+=r.all.n;total+=r.all.n*r.all.score;losses+=r.blunders;
    for(const key of Object.keys(phases)){
      const phase=r[key];
      if(!count(phase?.n)||!pct(phase.score)||phase.n>r.all.n)continue;
      phases[key][0]+=phase.n;phases[key][1]+=phase.n*phase.score;
    }
    for(const [k] of skills){
      const [n,m]=array(r.coach99?.[k]);
      if(count(n)&&count(m)&&m<=n&&n<=r.all.n){
        tactics[k].available+=n;tactics[k].missed+=m;
      }
    }
  }
  const average=(n,x)=>n?Math.round(10*x/n)/10:null;
  return {games:rows.length,moves,results,tactics,blunders:losses,
    per100:rate(losses,moves),accuracy:average(moves,total),
    opening:average(...phases.opening),endgame:average(...phases.endgame),
    score:rate(results.W+results.D/2,results.W+results.D+results.L)};
}

export function windows(rows,now,{side='all',days=30,opening=''}={}){
  const filtered=rows.filter(({r,name})=>(side==='all'||side===r.side)&&(!opening||opening===name));
  const current=filtered.filter(({r})=>r.day<=now&&r.day>now-days);
  const previous=filtered.filter(({r})=>r.day<=now-days&&r.day>now-2*days);
  return {current,now:summarizeRows(current),prior:summarizeRows(previous)};
}

const validTotals=s=>s&&pct(s.score)&&pct(s.draws)&&pct(s.mated)&&Number.isFinite(s.turns)&&s.turns>=0;
export function peerRows(data){
  const rows=[];
  for(const item of array(data?.clocks)){
    if(!clocks.includes(item?.pool)||!count(item.me?.games)||!count(item.rating)||
      !count(item.low)||item.high!==item.low+399||item.rating<item.low||item.rating>item.high||
      (item.me.games&&!validTotals(item.me)))continue;
    const p=item.peers;
    // Enforce the minimum at the rendering boundary as well as in the RPC.
    rows.push({...item,me:item.me.games?item.me:{games:0},
      peers:count(p?.players)&&p.players>=5&&validTotals(p)?p:null});
  }
  return rows.sort((a,b)=>clocks.indexOf(a.pool)-clocks.indexOf(b.pool));
}

function add(parent,tag,text='',cls=''){
  const n=document.createElement(tag);n.textContent=text;
  if(cls)n.className=cls;parent.append(n);return n;
}
function button(parent,label,action){
  const b=add(parent,'button',label);b.type='button';b.onclick=action;return b;
}
function select(parent,label,values,selected,action){
  const s=add(parent,'select');s.setAttribute('aria-label',label);
  for(const [value,title] of values)add(s,'option',title).value=value;
  s.value=selected;s.onchange=()=>action(s.value);return s;
}
const number=(n,s)=>n+' '+s+(n===1?'':'s');
function line(parent,name,text,other,heading=false){
  const cell=heading?'th':'td',tr=add(parent,'tr');
  const key=add(tr,'th',name);key.scope=heading?'col':'row';
  add(tr,cell,text);add(tr,cell,other);
}
function table(parent,a,b,c){
  const t=add(parent,'table');line(add(t,'thead'),a,b,c,true);
  return add(t,'tbody');
}
function stage(parent,title){add(parent,'h4',title)}
function replay({r},status){
  if(window.inMatch)return;
  try{
    const g=new Chess(r.start);
    for(const m of r.moves.trim().split(/\s+/)){
      if(!/^([a-h][1-8]){2}[qrbn]?$/.test(m))throw Error();
      g.move(m);
    }
    g.setHeader('Result',['1-0','0-1','1/2-1/2'].includes(r.result)?r.result:'*');
    window.academyReview(g.pgn(),r.side);
  }catch{status.textContent='Could not replay this game. Choose another review.'}
}

function patterns(parent,rows,day){
  if(!rows.length){
    add(parent,'p','Review a game and select your color to see patterns by opening, phase and type of move.');
    button(add(parent,'div','','row140'),'Review a game',()=>window.page('gameReview'));return;
  }
  const controls=add(parent,'div','','row140');
  const prefs={days:30,side:'all',opening:''};
  const openings=[...new Set(rows.map(x=>x.name))].sort();
  select(controls,'Analysis period',[7,30,90,365].map(n=>[n,n+' days']),30,v=>{prefs.days=Number(v);show()});
  select(controls,'Review color',[['all','Both colors'],['w','White'],['b','Black']],'all',v=>{prefs.side=v;show()});
  select(controls,'Review opening',[['','All openings'],...openings.map(x=>[x,x])],'',v=>{prefs.opening=v;show()});
  const content=add(parent,'div');
  function show(){
    content.replaceChildren();
    const {current,now:a,prior:b}=windows(rows,day,prefs);
    const summary=add(content,'p');summary.setAttribute('role','status');
    summary.textContent=number(a.games,'review')+' · '+number(a.moves,'move')+' · '+number(a.blunders,'blunder');
    if(!a.games){add(content,'p','No matching reviews. Try a wider period, another opening or both colors.');return}
    const panels=add(content,'div','','analysis-grid142');
    const left=add(panels,'div'),right=add(panels,'div');
    stage(left,'Progress by period');
    const main=table(left,'Measure','Recent','Prior');
    for(const [label,key,unit] of [['Reviews','games',''],['Accuracy','accuracy'],['Opening','opening'],['Endgame','endgame'],['Blunders / 100 moves','per100',''],['Game score','score']]){
      line(main,label,display(a[key],unit),display(b[key],unit));
    }
    add(left,'small','Each period spans '+prefs.days+' days by review date. Accuracy is weighted by moves. A win earns one point and a draw earns half. Unfinished results are omitted from game score.');
    stage(right,'Results by color');
    const colors=table(right,'Side','W / D / L','Accuracy');
    for(const [side,name] of [['w','White'],['b','Black']]){
      const s=summarizeRows(current.filter(x=>x.r.side===side));
      if(s.games)line(colors,name,[s.results.W,s.results.D,s.results.L].join(' / '),display(s.accuracy));
    }
    if(a.results['?'])add(right,'small',number(a.results['?'],'review')+' without a recorded result.');
    stage(right,'Missed opportunities');
    const types=table(right,'Top move','Missed','Miss rate');
    for(const [key,label] of skills){
      const {available:n,missed:m}=a.tactics[key];
      line(types,label,n?m+' / '+n:'—',display(rate(m,n)));
    }
    add(right,'small','A miss counts when you passed up a mate in one or lost at least 0.65 pawns of evaluation by missing a recommended capture or check. A dash means no recorded opportunity.');
    const list=add(content,'div');
    stage(list,'Opening breakdown');
    const entries=new Map();
    for(const r of current){
      if(!entries.has(r.name))entries.set(r.name,[]);
      entries.get(r.name).push(r);
    }
    const group=[...entries].sort((a,b)=>b[1].length-a[1].length);
    const message=add(list,'small');message.setAttribute('role','status');
    const cards=add(list,'div','','analysis-openings142');
    let limit=4;
    function pageOfOpenings(){
      cards.replaceChildren();
      for(const [name,rs] of group.slice(0,limit)){
        const stats=summarizeRows(rs),sample=rs.slice().sort((a,b)=>b.r.blunders-a.r.blunders||a.r.all.score-b.r.all.score)[0];
        const card=add(cards,'div');
        add(card,'strong',name);
        add(card,'small',number(stats.games,'game')+' · '+display(stats.opening)+' opening accuracy · '+number(stats.blunders,'blunder'));
        button(card,stats.games===1?'Review game':'Review toughest game',()=>replay(sample,message));
      }
      if(limit<group.length)button(cards,'More openings',()=>{limit+=4;pageOfOpenings()});
    }
    pageOfOpenings();
    add(list,'small','Uses your last 80 saved reviews, including imported games. Opening names follow the longest matching Academy line. The toughest game has the most blunders, then the lowest accuracy.');
  }
  show();
}

function comparison(parent,rows){
  const choices=add(parent,'div','','row140');
  let match=rows.find(x=>x.pool==='Rapid')||rows[0];
  for(const r of rows)if(r.me.games>match.me.games)match=r;
  select(choices,'Peer time control',rows.map(x=>[x.pool,x.pool]),match.pool,v=>{match=rows.find(x=>x.pool===v);show()});
  const content=add(parent,'div');content.setAttribute('aria-live','polite');
  function show(){
    content.replaceChildren();
    const {rating,low,high,me,peers}=match;
    add(content,'strong',match.pool+' · Your rating '+rating+' · Band '+low+'–'+high);
    add(content,'p',number(me.games,'rated game')+' in 90 days'+(peers?' · '+number(peers.players,'peer'):''));
    if(!peers)add(content,'p','Waiting for at least five other eligible players in this rating band. You can still study your own results.');
    if(me.games||peers){
      const body=table(content,'Measure','You','Peer average');
      for(const [key,label,unit] of [['score','Game score'],['draws','Draws'],['mated','Lost by checkmate'],['turns','Moves per game','']]){
        line(body,label,display(me[key],unit),display(peers?.[key],unit));
      }
    }
    if(peers&&me.games>=3){
      const diff=Math.round(10*(me.score-peers.score))/10;
      add(content,'p',diff?'Your game score is '+Math.abs(diff)+' percentage points '+(diff>0?'above':'below')+' the peer average.':'Your game score matches the peer average.');
    }
    if(me.games<3)add(content,'p','Play '+number(3-me.games,'more rated game')+' in this time control for a score comparison.');
    add(content,'small','Completed rated matchmaking games only. Peers share your current rating band and time control and have at least three games. Each peer has equal weight. A draw earns half a point. Checkmate losses are a share of all games. Short samples can be misleading.');
  }
  show();
}

export function mountAnalytics(host){
  if(!host)return;
  host.replaceChildren();
  const box=add(host,'details','','panel141 insights142');
  add(box,'summary','Advanced analysis');
  const tabs=add(box,'div','','row140'),body=add(box,'div');
  const currentProfile=window.academyLocalProfile;
  const day=Math.floor(Date.now()/86400000);
  let requestId=0,cache;
  const personal=button(tabs,'Review patterns',()=>render(false));
  const peers=button(tabs,'Peer comparison',()=>render(true));
  async function render(remote){
    const ticket=++requestId;
    personal.setAttribute('aria-pressed',String(!remote));
    peers.setAttribute('aria-pressed',String(remote));
    body.replaceChildren();
    if(window.inMatch||currentProfile!==window.academyLocalProfile)return;
    if(!remote){
      let memory=[];
      try{memory=JSON.parse(localStorage.getItem('gm84:'+currentProfile+':memory85')||'[]')}catch{}
      const lines=typeof lessons==='undefined'?[]:lessons;
      patterns(body,reviewRows(memory,day,lines),day);return;
    }
    if(!currentProfile||currentProfile==='guest'){add(body,'p','Sign in to compare rated games.');return}
    if(cache){comparison(body,cache);return}
    const note=add(body,'p','Loading peer averages…');note.setAttribute('role','status');
    const valid=()=>ticket===requestId&&box.isConnected&&currentProfile===window.academyLocalProfile&&!window.inMatch;
    try{
      const {rpc}=await import('./gallery.js?v=123');
      if(!valid())return;
      const data=await rpc('academy_peers142',{});
      if(!valid())return;
      if(data?.error==='active'){note.textContent='Finish your online game to compare results.';return}
      const rows=peerRows(data);
      if(!rows.length)throw Error('Unavailable');
      cache=rows;body.replaceChildren();comparison(body,rows);
    }catch{
      if(!valid())return;
      note.textContent='Peer results are unavailable. Your saved reviews still work.';
      button(add(body,'div','','row140'),'Retry comparison',()=>render(true));
    }
  }
  // Defer the opening lookup until this panel is expanded. Follow-up
  // visits get fresh data when the containing coach view remounts.
  box.ontoggle=()=>{if(box.open&&!requestId)render(false)};
}
