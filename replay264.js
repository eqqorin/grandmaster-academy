import {Chess} from './assets/chess.mjs';
import {progress263} from './learning244.js';
import {enabled} from './signals125.js?v=125';
import {mountHabits} from './habits264.mjs';
import {mountPath} from './path264.mjs';
import {catalog,pick,seenIn,due,titles,label} from './decisions264.mjs';
import {el,get,save} from './state84.js?v=84';

const account=window.academyLocalProfile;
const valid=()=>!!account&&account!=='guest'&&account===window.academyLocalProfile&&!window.inMatch;
const here=id=>valid()&&el(id)?.isConnected&&!el(id).classList.contains('hidden');
const fmt=s=>new Date(s).toLocaleString(undefined,{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
let active=null,summary=null,revision=0,refresh=0,request=0,opened=false;
function node(root,tag,copy,style){
 const e=document.createElement(tag);
 if(copy!=null)e.textContent=copy;
 if(style)e.className=style;
 root.append(e);return e;
}
function action(root,copy,fn,style){
 const b=node(root,'button',copy,style);b.type='button';
 b.onclick=()=>{if(valid())fn(b)};return b;
}
function message(e,value){if(e)e.textContent=value}
function updateStatus(text){message(el('save264'),text)}
const panel=el('moment264');
const training=el('apply264');
function clearReview(){
 active=null;opened=false;
 panel.hidden=true;panel.replaceChildren();
 el('gameReview').classList.remove('try264');
}
function stop(){
 revision++;request++;refresh++;clearReview();training.replaceChildren();training.hidden=true;summary=null;
 el('habits264').replaceChildren();el('path264').replaceChildren();
}
for(const event of ['identityChanged','liveStart'])window.addEventListener(event,stop);
function board(root,card,check){
 root.classList.add('study243');
 const stamp=++revision,game=new Chess(card.fen),white=game.turn()==='w',squares=new Map();
 const current=()=>stamp===revision&&valid()&&root.isConnected;
 const layout=node(root,'div',null,'exercise243');
 const left=node(layout,'div');
 const field=node(left,'div',null,'squares243');
 field.setAttribute('role','group');
 field.setAttribute('aria-label',(white?'White':'Black')+' to move. Select a piece and destination.');
 const right=node(layout,'div',null,'question264');
 node(right,'small',(check?'NEW POSITION':('MOVE '+card.number))+'  ·  '+(white?'WHITE':'BLACK')+' TO MOVE');
 node(right,'h3',card.prompt);
 if(!check)node(right,'p',card.cue);
 const status=node(right,'p','Select a piece, then its destination.','response264');
 status.setAttribute('role','status');
 const choices=node(right,'div',null,'actions264');
 const details=node(right,'div',null,'evidence264');
 let selected='',options=[],drag='',assisted=!!check?.hinted,pending=false,done=false,missed=false;
 const files=white?'abcdefgh':'hgfedcba',names={k:'king',q:'queen',b:'bishop',r:'rook',n:'knight',p:'pawn'};
 for(let i=0;i<64;i++){
  const sq=files[i%8]+(white?8-(i>>3):1+(i>>3));
  const b=action(field,'',()=>choose(sq));
  b.dataset.cell=sq;b.dataset.shade=String((i+(i>>3))%2);
  b.onpointerdown=e=>{if(!done&&!pending&&e.button===0&&game.get(sq)?.color===game.turn()){drag=sq;b.setPointerCapture?.(e.pointerId)}};
  b.onpointercancel=()=>{drag=''};
  b.onpointerup=e=>{
   const to=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-cell]');
   const from=drag;drag='';
   if(from&&to&&field.contains(to)&&to.dataset.cell!==from){
    selected='';choose(from);choose(to.dataset.cell);
    b.addEventListener('click',ev=>ev.stopImmediatePropagation(),{once:true,capture:true});
   }
  };
  b.onkeydown=e=>{
   const off={ArrowUp:-8,ArrowDown:8,ArrowLeft:-1,ArrowRight:1}[e.key];
   if(off){e.preventDefault();field.children[i+off]?.focus()}
   if(e.key==='Escape'){selected='';options=[];paint()}
  };
  squares.set(sq,b);
 }
 function paint(move){
  for(const [sq,b] of squares){
   const p=game.get(sq);b.replaceChildren();
   b.setAttribute('aria-label',sq+(p?' '+(p.color==='w'?'White ':'Black ')+names[p.type]:' empty'));
   b.setAttribute('aria-pressed',String(sq===selected));
   b.classList.toggle('target243',options.some(m=>m.to===sq));
   b.classList.toggle('last264',!!move&&[move.from,move.to].includes(sq));
   if(p)b.append(window.academyPiece('kqrbnp'.indexOf(p.type)+(p.color==='w'?0:6)));
   if(sq[0]===files[0])node(b,'span',sq[1],'rank243');
   if(+sq[1]===(white?1:8))node(b,'span',sq[0],'file243');
  }
 }
 function choose(sq){
  if(!current()||done||pending)return;
  const moves=options.filter(m=>m.to===sq);
  if(moves.length>1){
   choices.replaceChildren();message(status,'Choose a promotion piece.');
   for(const m of moves)action(choices,names[m.promotion],()=>attempt(m.lan));
   action(choices,'Cancel',tools);return;
  }
  if(moves.length)return attempt(moves[0].lan);
  selected=game.get(sq)?.color===game.turn()&&selected!==sq?sq:'';
  options=selected?game.moves({square:selected,verbose:true}):[];
  if(!options.length)message(status,'Select a piece with a legal move.');
  paint();tools();
 }
 function showLine(u){
  game.load(card.fen);selected='';options=[];paint(game.move(u));
 }
 async function assist(reveal){
  if(!current()||pending||done)return;
  if(check&&!assisted){
   pending=true;
   try{
    const reply=await progress263('hint',{key:check.key,family:check.family});
    if(!current())return;
    const saved=reply.checks.find(c=>c.key===check.key);
    if(!saved?.hinted||saved.outcome||saved.family!==check.family)throw Error();
    summary=reply;
   }catch{if(current())message(status,'Reconnect before revealing a hint.');return}
   finally{pending=false}
  }
  assisted=true;
  if(reveal)await attempt(card.answers[0],true);
  else message(status,card.hint+' This counts as guided practice.');
 }
 function tools(){
  choices.replaceChildren();
  action(choices,'Hint',()=>assist(false));action(choices,'Show answer',()=>assist(true));
 }
 async function attempt(u,reveal=false){
  if(done||pending||!current())return;
  const rightMove=card.answers.includes(u);
  let outcome=rightMove&&!assisted&&!missed?'clean':rightMove?'assisted':'miss';
  if(check){
   pending=true;message(status,'Saving the first attempt…');
   try{
    const reply=await progress263('result',{key:check.key,family:check.family,move:u,hint:assisted});
    if(!current())return;
    const rec=reply.checks.find(c=>c.key===check.key);
    if(!rec||rec.family!==check.family||!['clean','miss','assisted'].includes(rec.outcome))throw Error();
    outcome=rec.outcome;summary=reply;
   }catch{
    if(!current())return;
    message(status,'No confirmation yet. Reconnect and retry saving this move.');
    choices.replaceChildren();action(choices,'Retry save',()=>{pending=false;attempt(u,reveal)});return;
   }
  }
  if(!check&&!rightMove){
   missed=true;selected='';options=[];paint();tools();
   const trial=new Chess(card.fen),move=trial.move(u);
   const mate=trial.moves().find(m=>m.endsWith('#'));
   message(status,move.san+(mate?' allows '+mate+'.':card.equivalent?' doesn’t meet the goal.':' differs from the engine line.')+' Try again or compare moves.');
   return;
  }
  done=true;pending=false;showLine(u);
  choices.replaceChildren();
  message(status,reveal?'Answer shown · guided practice':check?
   outcome==='clean'?'Solved on the first try without help.':outcome==='assisted'?'Guided attempt recorded.':'First attempt recorded. Compare the moves.':
   missed||assisted?'You found it with practice.':'You found it on your first try.');
  const answers=card.answers.map(a=>label(card.fen,a));
  node(details,'strong',(answers.length>1?'Accepted moves · ':'Solution · ')+answers.join(', '));
  node(details,'p',card.why);
  if(card.reply)node(details,'p','Stockfish line · '+card.reply);
  if(!check)action(choices,'Played · '+card.played,()=>showLine(card.chosen));
  for(const a of card.answers)action(choices,label(card.fen,a),()=>showLine(a));
  action(choices,'Reset board',()=>{game.load(card.fen);paint()});
  action(choices,check?'See progress':'Train in My Coach',()=>check?renderProgress(true):window.page('coach'),'primary');
 }
 tools();paint();
 if(assisted)message(status,card.hint+' This is guided practice.');
}
function mountMoment(detail){
 if(!valid())return;
 const {rows,side,elo,result}=detail;
 const auto=opened;clearReview();
 let card;
 try{card=pick(rows,side,window.academyHome84?.rating||Number(elo)||800)}catch{return}
 if(!card)return;
 active={card,side,moves:rows.map(r=>r.played).join(','),result,exclude:seenIn(rows)};
 panel.hidden=false;
 const heading=node(panel,'div',null,'bar264');
 const title=node(heading,'strong',card.positive?'A decision worth repeating':'Try this decision again');
 title.tabIndex=-1;
 const control=action(heading,'Try on the board',toggle);
 const box=node(panel,'div');box.hidden=true;
 const receipt=node(panel,'small','Waiting for account sync…');receipt.id='save264';receipt.setAttribute('role','status');
 function toggle(){
  if(!here('gameReview'))return;
  box.hidden=!box.hidden;el('gameReview').classList.toggle('try264',!box.hidden);
  control.textContent=box.hidden?'Try on the board':'Full report';control.setAttribute('aria-expanded',String(!box.hidden));
  if(!box.hidden&&!box.childElementCount)board(box,card);
  title.focus({preventScroll:true});panel.scrollIntoView({block:'start'});
 }
 if(auto&&here('gameReview'))toggle();
}
window.addEventListener('completed246',e=>mountMoment(e.detail));
window.addEventListener('beginReview264',()=>{clearReview();opened=true});
for(const id of ['reviewPGN','trainingSide'])el(id).addEventListener('input',clearReview);
el('reviewStart').addEventListener('click',clearReview,true);
el('reviewStop').addEventListener('click',clearReview);
el('edit70').addEventListener('click',()=>{if(el('gameReview').classList.contains('try264'))clearReview()});
function pendingChecks(){
 const list=get('ready264',[]);
 return Array.isArray(list)?list.filter(r=>typeof r?.key==='string'&&r.at>Date.now()-7*86400000):[];
}
function queueReview(args){
 save('ready264',[...pendingChecks().filter(r=>r.key!==args.key),{...args,at:Date.now()}].slice(-20));
}
let syncing=false;
async function drain(){
 if(!valid()||syncing||!navigator.onLine)return;
 syncing=true;
 try{
  for(const rec of pendingChecks()){
   if(!valid())break;
   const {at,...payload}=rec;
   payload.analytics=payload.analytics===true&&enabled();
   try{
    const response=await progress263('review',payload);
    if(!valid()||!Array.isArray(response.checks))break;
    summary=response;
    save('ready264',pendingChecks().filter(r=>r.key!==payload.key));
    const check=response.checks.find(c=>c.key===payload.key||c.game===response.game);
    if(active?.key===payload.key&&check)updateStatus('Saved to your account · '+(check.outcome?'Check completed':('New position opens '+fmt(check.opens))));
    if(active?.key===payload.key&&!check&&payload.skill!=='unsupported')updateStatus('Saved to your account. No fresh check for this skill yet. Continue with daily practice.');
    if(!training.querySelector('.exercise243'))renderProgress();
   }catch{if(valid()&&active?.key===payload.key)updateStatus('Review saved · follow-up waiting to sync.')}
  }
 }finally{syncing=false}
}
// Keep just the task metadata while the existing device outbox owns the PGN.
// Both consent and review identity are checked again after its receipt arrives.
function intents(){
 const list=get('intent264',[]);
 return Array.isArray(list)?list.filter(r=>r?.at>Date.now()-7*86400000):[];
}
window.addEventListener('reviewKey264',({detail:{key,data,result,rows,side}})=>{
 if(!valid())return;
 const current=!!active&&active.side===side&&active.moves===data.moves.map(m=>m.uci).join(',');
 if(current)active.key=key;
 if(!['1-0','0-1','1/2-1/2'].includes(result))return;
 const card=current?active.card:null;
 const supported=card?.skill&&!card.positive;
 const intent={key,skill:supported?card.skill:'unsupported',ply:supported?card.ply:undefined,
  analytics:enabled()&&rows[0].fen===new Chess().fen(),exclude:seenIn(rows),at:Date.now()};
 save('intent264',[...intents(),intent].slice(-40));
});
window.addEventListener('savedDecision264',({detail})=>{
 if(!valid()||detail.receipt?.ack!==detail.key)return;
 const {key,data}=detail;
 const info=intents().find(r=>r.key===key);
 if(active?.key===key)updateStatus(info?'Saved to your account':'Review saved. Include a final game result to schedule a new position.');
 if(!info)return;
 queueReview({...info,pgn:data.pgn,side:data.side});
 save('intent264',intents().filter(r=>r.key!==key));
 drain();
});
function renderProgress(showResults=false){
 if(!summary||!valid()||!Array.isArray(summary.checks))return;
 const next=due(summary.checks),waiting=summary.checks.filter(c=>!c.outcome&&Date.parse(c.opens)>Date.now()).sort((a,b)=>Date.parse(a.opens)-Date.parse(b.opens))[0];
 const count=summary.checks.filter(c=>['clean','miss','assisted'].includes(c.outcome));
 const clean=count.filter(c=>c.outcome==='clean');
 const quick=el('continue264');
 quick.dataset.replay351=next?'Try a new position':waiting?'Practice · check scheduled':'';
 message(quick,quick.dataset.training351||quick.dataset.replay351||'Today’s training');
 if(!here('coach'))return;
 mountHabits(el('habits264'),summary);
 // Keep due positions visible. Past results and optional XP belong with the goals.
 const more=el('trainingDetails351');
 if(next||waiting)more.before(training);
 else {
  more.querySelector('summary').after(training);
  if(showResults)more.open=true;
 }
 training.hidden=false;training.replaceChildren();
 const top=node(training,'div',null,'bar264');
 node(top,'strong','From your reviews');
 if(next)action(top,'Try a new position',()=>start(next),'primary');
 if(waiting)node(training,'p',titles[waiting.skill]+' · Next check opens '+fmt(waiting.opens)+'.');
 if(!next&&!waiting&&!count.length)node(training,'p','Review a finished game. When a matching position is available, try it two days later without hints.');
 if(count.length){
  node(training,'p',clean.length+' of '+count.length+' new positions solved first try without hints. Includes guided attempts in the total.');
  const bySkill=new Map();
  for(const q of count){const rows=bySkill.get(q.skill)||[];rows.push(q);bySkill.set(q.skill,rows)}
  for(const [skill,items] of bySkill){
   const solved=items.filter(q=>q.outcome==='clean');
   const days=new Set(solved.map(q=>new Date(q.resolved).toDateString()));
   const row=node(training,'div',null,'skill264');
   node(row,'span',titles[skill]);const meter=node(row,'progress');meter.max=items.length;meter.value=solved.length;
   meter.setAttribute('aria-label',titles[skill]+' first tries');
   node(row,'strong',solved.length+' / '+items.length+(days.size>=2?' · Applied twice':''));
  }
 }
 const settings=node(training,'details');
 node(settings,'summary',summary.enabled?'Private study XP · '+summary.xp+' points':'Optional study XP');
 const xp=Number(summary.xp)||0,thresholds=[0,50,150,300,500],level=thresholds.filter(n=>xp>=n).length;
 node(settings,'p',summary.enabled?'Study level '+level+' · '+summary.today+' / 25 today'+(thresholds[level]?' · '+(thresholds[level]-xp)+' to the next level.':' · Highest level reached.'):'Earn private practice points. Your rating, lessons and titles stay the same.');
 node(settings,'p','A clean new position earns up to 10 points. Replays and guided solves do not earn points.');
 action(settings,summary.enabled?'Turn off XP':'Enable private XP',async b=>{
  b.disabled=true;try{const reply=await progress263('xp',{enabled:!summary.enabled});if(valid()){summary=reply;renderProgress();const s=training.querySelector('details');if(s)s.open=true}}
  catch{message(b,'Could not save · retry');b.disabled=false}
 });
}
async function start(check){
 const card=catalog.find(c=>c.family===check.family&&c.skill===check.skill);
 if(!here('coach')||!card)return;
 const k=++request;refresh++;
 training.replaceChildren();node(training,'p','Loading your position…');
 try{
  const res=await progress263('start',{key:check.key,family:card.family});
  if(k!==request||!here('coach'))return;
  const rec=res.checks.find(c=>c.key===check.key);
  summary=res;
  if(!rec?.started||rec.outcome||rec.family!==card.family)return renderProgress();
  training.replaceChildren();training.dataset.active='1';
  const box=node(training,'div');
  action(training,'Back to progress',()=>{revision++;renderProgress(true)});
  board(box,card,rec);training.scrollIntoView({block:'start'});
 }catch{if(k===request&&here('coach')){renderProgress();node(training,'p','Unable to open this check. Reconnect and try again.')}}
}
async function load(){
 if(!valid())return;
 const id=++refresh;
 try{const res=await progress263('read',{});if(valid()&&id===refresh&&Array.isArray(res?.checks)){summary=res;renderProgress()}}
 catch{if(here('coach')&&!summary){training.hidden=false;training.replaceChildren();action(training,'Reconnect to view follow-ups',load)}}
}
window.addEventListener('visit',e=>{
 request++;
 if(e.detail!=='gameReview'){opened=false;el('gameReview').classList.remove('try264');const box=panel.children[1];if(box){box.hidden=true;box.replaceChildren();const b=panel.querySelector('button');b.textContent='Try on the board';b.setAttribute('aria-expanded','false')}}
 if(e.detail!=='coach'){training.replaceChildren();training.hidden=true}
 if(e.detail==='coach'&&valid()){mountPath(el('path264'));mountHabits(el('habits264'),summary||{checks:[]})}
 if(['home','coach'].includes(e.detail)){renderProgress();load();drain()}
});
window.addEventListener('online',()=>{drain();if(here('coach')&&!training.querySelector('.exercise243'))load()});
window.addEventListener('academyReady',()=>{if(valid()){drain();if(here('coach')||here('home'))load()}});
