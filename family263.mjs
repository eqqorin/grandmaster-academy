import {Chess} from './assets/chess.mjs';

const names={
 'finish.mate':'Finishing a mate','defend.mate':'Preventing mate','win.material':'Winning material',
 'promote.pawn':'Promotion','improve.piece':'Piece activity','knight.fork':'Knight fork'
};
const label=g=>(g.mode==='import'?'Review saved ':'Played ')+(g.day||g.date)+' · '+g.side+
 (g.clock?' · '+g.clock:'')+(g.result&&g.result!=='*'?' · '+g.result:'');
const rate=s=>s.attempted?s.solved+' / '+s.attempted:'No attempts';
export function summary(current,previous){
 const started=current.attempted+current.games+current.lessons+current.reviews+current.transfers;
 if(!started)return 'No activity was recorded for this month. Choose one short lesson together when the student is ready.';
 const lines=['Completed '+current.lessons+' lessons and saved '+current.reviews+' game reviews.'];
 if(current.attempted>=5&&previous.attempted>=5){
  lines.push('Practice moves were correct on '+rate(current)+' attempts, compared with '+rate(previous)+' the month before.');
 }else lines.push('There are too few comparable practice moves for a monthly trend.');
 if(current.transfers)lines.push(current.clean+' of '+current.transfers+' new positions were solved on the first try without a hint.');
 lines.push(current.clean<current.transfers?'Ask which threat they noticed before moving. Try a new example in a few days.':
   'Ask them to show one move they are proud of and explain the opponent’s best reply.');
 return lines.join(' ');
}

function trend(root,points,add){
 const pools=[...new Set(points.map(x=>x.pool))];
 add(root,'h4','Rating by time control');
 if(!pools.length)add(root,'p','Trends start with new rated games. Imported games and practice scores are excluded.');
 for(const pool of pools){
  const series=points.filter(s=>s.pool===pool);
  const last=series.at(-1),delta=last.rating-series[0].rating;
  const row=add(root,'div',null,'trend263');
  add(row,'strong',pool+' · '+last.rating);
  if(series.length<2){add(row,'small',last.day+' · Waiting for a second game.');continue}
  const values=series.map(s=>s.rating),min=Math.min(...values),range=Math.max(...values)-min;
  const chart=document.createElementNS('http://www.w3.org/2000/svg','svg');
  chart.setAttribute('viewBox','0 0 300 52');
  chart.setAttribute('aria-hidden','true');
  const line=document.createElementNS(chart.namespaceURI,'polyline');
  line.setAttribute('points',values.map((y,i)=>
    (3+i*294/(series.length-1))+','+(range?47-42*(y-min)/range:26)).join(' '));
  chart.append(line);row.append(chart);
  add(row,'small',(delta>0?'+':'')+delta+' across '+series.length+' recorded ratings · '+series[0].day+' to '+last.day);
  const history=add(row,'details');add(history,'summary','Rating values');
  for(const x of series)add(history,'div',x.day+' · '+x.rating);
 }
}

function report(root,data,api){
 const {add,lessonFor}=api;
 const {current,closed,earlier,themes,rates}=data;
 add(root,'h4','Progress · UTC');
 for(const s of [earlier,closed,current]){
  const row=add(root,'section',null,'month263');
  add(row,'strong',s.month+(s===current?' so far':''));
  add(row,'small',s.lessons+' lessons · '+s.games+' online games · '+s.reviews+' saved reviews');
  if(s.attempted){
   const progress=add(row,'progress');progress.value=s.solved;progress.max=s.attempted;
   progress.setAttribute('aria-label',s.month+' correct practice moves');
   add(row,'span',rate(s)+' correct');
  }else add(row,'span','No practice moves recorded');
 }
 add(root,'h4','Monthly report · '+closed.month);
 add(root,'p',summary(closed,earlier));
 add(root,'small','Generated from recorded activity. Practice positions can differ in difficulty.');
 trend(root,rates,add);
 add(root,'h4','What to practice');
 add(root,'small','Up to 120 recorded practice attempts from the last 90 days. Repeated positions count as practice.');
 if(!themes.length)add(root,'p','Complete a lesson quiz to start collecting examples.');
 for(const t of themes.slice(0,3)){
  const c=lessonFor(t.slug);
  if(c)add(root,'p',c.title+' · '+t.solved+' / '+t.seen+' correct'+(t.seen<5?' · Still gathering examples':''));
 }
}

function suggest(root,link,data,api){
 const {add,button,lessonFor}=api;
 const pending=new Set((link.tasks||[]).filter(t=>!t.done).map(t=>t.lesson));
 const priority=data.report?.themes.find(t=>t.seen>=5&&t.solved<t.seen&&!pending.has(t.slug));
 const slug=priority?.slug||['first-capture','castle','back-rank','knight-fork','remove-guard','promotion',
  'deflection','black-counter','underpromotion','smother'].find(s=>!pending.has(s)&&
  (lessonFor(s)?.rating||0)<=(link.rating??1000));
 const c=lessonFor(slug);
 add(root,'h4','Suggested practice');
 if(!c){add(root,'p','Review pending assignments with the student before adding another.');return}
 add(root,'strong',c.title);
 add(root,'p',priority?'The student found '+priority.solved+' of '+priority.seen+' recorded moves in this lesson.':
  'Use this short diagnostic to learn how the student checks threats. It is not evidence of a weakness.');
 add(root,'p','Today, explain the threat for two minutes and play the lesson. In three days, ask the student to find the idea in a different position.');
 const editor=root.closest('article')?.querySelector(':scope > .editor');
 if(!editor)return;
 button(root,'Prepare assignment',()=>{
  const select=editor.querySelector('select'),due=editor.querySelector('input[type=date]');
  select.value=c.slug;
  due.value=new Date(Date.now()+3*86400000).toISOString().slice(0,10);
  select.focus();
  editor.scrollIntoView({block:'nearest'});
 });
 add(root,'small','You can edit the lesson and deadline before assigning it.');
}

function replay(box,g,add){
 add(box,'strong',label(g));
 const moves=g.moves||[];
 if(!moves.length){add(box,'small','No moves recorded.');return}
 const game=new Chess();
 // No PGN headers, comments or engine notes. A nonstandard starting board
 // may not be available. Never present a failed reconstruction as a game.
 let printed=[];
 try{
  printed=moves.map((uci,i)=>{
   const m=game.move(uci);
   return (i%2?'':(i/2+1)+'. ')+m.san;
  });
 }catch{printed=moves}
 if(g.ply&&printed[g.ply-1])add(box,'p','Discuss '+printed[g.ply-1]+' · '+(names[g.skill]||'Compare two candidate moves'));
 const log=add(box,'div',null,'moves263');
 for(const [i,s] of printed.entries())add(log,i+1===g.ply?'mark':'span',s);
 add(box,'small','Discuss what changed and which reply the student considered. Coordinates appear if the original board cannot be reconstructed.');
}

export function mount(host,link,api){
 const {add,button,current,rpc,tasks}=api;
 const student=link.mine,coach=link.kind==='coach';
 const details=add(host,'details');
 add(details,'summary',student?'Manage sharing'+(coach?' and assignments':''):coach?'Training plan and shared games':'Monthly report and ratings');
 const status=add(details,'small');status.setAttribute('role','status');
 const panel=add(details,'div');
 let run=0,expiry;
 function clear(){
  run++;clearTimeout(expiry);panel.replaceChildren();status.textContent='';
 }
 async function load(op='read',args={}){
  if(!current()||!details.open)return;
  clear();
  const id=run;
  status.textContent='Checking access…';
  try{
   const data=await rpc(op,args);
   if(!current()||run!==id)return;
   if(typeof data?.monthly!=='boolean')throw Error();
   status.textContent=op==='read'?'':'Saved.';
   if(student){
    add(panel,'p','Optional monthly reports include activity, lesson results and rating history. Your game moves and notes stay private.');
    const share=button(panel,data.monthly?'Stop sharing monthly reports':'Share monthly reports',()=>{
     if(data.monthly||confirm('Share the current and two previous months of activity and recent ratings with '+link.adult+'?'))
      load('scope',{enabled:!data.monthly});
    });
    share.setAttribute('aria-pressed',String(data.monthly));
   }else if(data.report)report(panel,data.report,api);
   else add(panel,'p','The student can choose to share monthly reports and rating history from My learning.');
   if(coach){
    for(const t of link.tasks||[]){
     if(t.done||!tasks.has(t.id))continue;
     if(data.acks?.includes(t.id))add(panel,'small',api.lessonFor(t.lesson).title+' · Acknowledged');
     else if(student)button(panel,'Acknowledge '+api.lessonFor(t.lesson).title,()=>load('ack',{task:t.id,lesson:t.lesson,due:t.due}));
    }
    if(!student)suggest(panel,link,data,api);
    add(panel,'h4',student?'Choose a game':'Shared games');
    if(student)add(panel,'small','Share a move list, side, date, result and review topic for up to 30 days. Opponent names, comments and private notes are excluded. Recent games and active shares appear first.');
    if(!data.games?.length)add(panel,'p',student?'Save a review or finish an online game first.':'No games have been shared.');
    for(const g of data.games||[]){
     const row=add(panel,'section',null,'entry263');
     add(row,'strong',label(g));
     if(g.expires)add(row,'small','Access ends '+new Date(g.expires).toLocaleDateString());
     if(student)button(row,g.expires?'Stop sharing game':'Share game',()=>{
      if(g.expires||confirm('Share this game’s moves and review topic with '+link.adult+' for 30 days?'))
       load('share',{game:g.id,enabled:!g.expires});
     });
     else{
      const box=add(row,'div');
      const open=button(row,'Show shared moves',async()=>{
       if(box.childElementCount){box.replaceChildren();open.textContent='Show shared moves';return}
       open.disabled=true;
       try{
        const game=await rpc('game',{game:g.id});
        if(!current()||id!==run)return;
        replay(box,game,add);open.textContent='Hide moves';
       }catch{if(current()&&id===run)load()}
       finally{open.disabled=false}
      });
     }
    }
   }
   button(panel,'Refresh details',()=>load());
   // Never persist shared data. Close and recheck after a short viewing window.
   expiry=setTimeout(()=>{details.open=false;clear()},90000);
  }catch{
   if(current()&&id===run){
    clear();status.textContent='Details unavailable. Check the connection and permissions before retrying.';
    button(panel,'Retry details',()=>load());
   }
  }
 }
 details.ontoggle=()=>{if(details.open)load();else clear()};
}
