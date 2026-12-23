import {courses} from './courses.js?v=83';
import {startPlan84} from './academy.js?v=170';
import * as training from './training.js?v=123';
import {get,save,today} from './state84.js?v=84';
import {archive,stats,bookIndex,compareOpening,bookQuiz,puzzleSet,checkPuzzle,master,topics,tiers,pathPlan} from './progress141.js';

export function learning({member,el,storage,cloud,add,row,button,listed,train,personalCards}){
  let ticket=0,period=30;
  const select=(line,label,values,chosen,fn)=>{
    const field=add(line,'select');
    field.setAttribute('aria-label',label);
    for(const [key,value] of values)field.add(new Option(value,key));
    field.value=chosen;field.onchange=()=>fn(field.value);
    return field;
  };
  function history(){
    const before=training.reportHistory141?.()??get('report141');
    const current=archive(before,get('memory85',[]),get('ratings85',{}),today());
    if(before||current.games.length||Object.keys(current.weeks).length){
      if(training.reportHistory141)training.reportHistory141(current);
      else save('report141',current);
    }
    return current;
  }
  function start(i,tier){
    if(window.inMatch)return;
    if(tier!==3){
      const mark=get('bookmark');
      window.resumeLesson85(mark?.id===i?mark:{id:i,ply:0,assisted:false});
      return;
    }
    const [title,hint]=topics[i],lesson=master[i].slice();
    lesson[0]='master141'+lesson[0];
    startPlan84([lesson],()=>{},()=>page('paths'),'Master · '+title);
    el('topic').textContent=title;
    el('idea').textContent=hint;
  }
  function path(){
    const box=el('path141');box.replaceChildren();
    const state=storage('gm-study')||{},now=today();
    const choice=get('tier141','auto');
    const plan=pathPlan(state,stats(history().games,now,30),get('rating',400),choice);
    const {tier,ids,pending,next,reason}=plan;
    const heading=row(box);
    add(heading,'strong','Your next lesson','heading141');
    select(heading,'Learning level',[['auto','Adaptive'],...tiers.map(t=>[t,t])],choice,
      v=>{save('tier141',v);path()});
    const name=i=>tier===3?topics[i][0]:courses[i][1];
    const done=ids.length-pending.length;
    add(box,'small',tiers[tier]+' · '+done+' of '+ids.length+' passed');
    const meter=add(box,'progress');meter.setAttribute('aria-label',tiers[tier]+' path');meter.max=ids.length;meter.value=done;
    add(box,'p',reason);
    const line=row(box);
    button(line,name(next),()=>start(next,tier),'primary');
    if(tier===3)add(box,'p',topics[next][1]);
    const list=add(box,'details');
    add(list,'summary',tiers[tier]+' course · '+ids.length+' lessons');
    const units=add(list,'div','','units141');
    for(const i of ids){
      const b=button(units,(!pending.includes(i)?'✓ ':'')+name(i),()=>start(i,tier));
      if(tier===3&&i>=9&&pending.some(k=>k<9))b.disabled=true;
    }
    if(tier===3)add(list,'small','Pass the first nine lessons to unlock the three-part final. Puzzle ratings describe difficulty. Completing this course does not award a chess title.');
  }
  function report(){
    const {games,weeks}=history(),box=el('report141'),now=today();
    box.replaceChildren();
    const heading=row(box);
    add(heading,'strong','Improvement report','heading141');
    select(heading,'Report period',[7,30,90,365].map(n=>[n,n+' days']),period,n=>{period=Number(n);report()});
    const a=stats(games,now,period),b=stats(games,now-period,period);
    const compare=a.count>=2&&b.count>=2;
    add(box,'p',a.count+' reviewed '+(a.count===1?'game':'games')+' · '+b.count+' in the previous '+period+' days');
    if(!games.length){
      add(box,'p','Review a completed game to start tracking accuracy and blunders.');
      button(row(box),'Review a game',()=>page('gameReview'));return;
    }
    const grid=add(box,'div','','stats141');
    function metric(title,n,prev,unit='',lower=false,ready=compare){
      const cell=add(grid,'div');add(cell,'small',title);
      add(cell,'strong',n==null?'—':n+unit);
      if(ready&&n!=null&&prev!=null){
        const delta=Math.round((n-prev)*10)/10;
        add(cell,'small',!delta?'No change':(delta>0?'+':'')+delta+(unit?' pts':''),delta&&(lower?delta<0:delta>0)?'up141':'');
      }
    }
    metric('Accuracy',a.accuracy,b.accuracy,'%');
    metric('Blunders / game',a.blunders,b.blunders,'',true);
    metric('Opening',a.opening,b.opening,'%');
    metric('Endgame',a.endgame,b.endgame,'%');
    const latest=d=>Object.entries(weeks).filter(([w])=>Math.min(now,w*7+3)<=d&&w*7+3>d-period).sort(([x],[y])=>y-x)[0]?.[1];
    if(latest(now)!=null)metric('Latest weekly rating',latest(now),latest(now-period),'',false,true);
    if(!compare)add(box,'p','Accuracy and blunder comparisons need two reviewed games in both periods.');
    const trend=add(box,'details');add(trend,'summary','Accuracy over time');
    const n=period===7?7:6;
    for(let i=n;i>0;i--){
      const end=now-Math.round((i-1)*period/n),span=end-now+Math.round(i*period/n);
      const sample=stats(games,end,span);
      const line=add(trend,'div','','week141');
      const date=d=>new Date(d*86400000).toLocaleDateString(undefined,{month:'short',day:'numeric',timeZone:'UTC'});
      add(line,'small',(span>1?date(end-span+1)+' – ':'')+date(end));
      const meter=add(line,'progress');meter.max=100;meter.value=sample.accuracy||0;
      meter.setAttribute('aria-label','Accuracy for '+sample.count+' games through '+date(end));
      add(line,'span',sample.count?sample.accuracy+'% ('+sample.count+')':'—');
    }
    add(trend,'small','Based on the review date and selected side. Accuracy is weighted by moves. Each game counts once. Up to 2,000 reviews over two years are kept. Older data starts with your available history.');
    const focus=['opening','endgame'].filter(k=>a[k]!=null&&a[k]<a.accuracy).sort((x,y)=>a[x]-a[y])[0];
    if(a.count>=2)add(box,'p',focus?'Focus on your '+focus+'. It trails your overall accuracy by '+(a.accuracy-a[focus])+' points.':
      a.blunders>=1?'Pause before each move and look for your opponent’s forcing replies.':'Keep working through your saved positions to reinforce your decisions.');
    const actions=row(box);
    button(actions,'Your next lesson',()=>page('paths'));
    if(personalCards().length)button(actions,'Train my mistakes',()=>puzzles());
    else button(actions,'Review another game',()=>page('gameReview'));
  }
  function puzzles(theme='',source){
    if(window.inMatch)return;
    const cards=personalCards().filter(c=>!source||c.source===source);
    const items=puzzleSet(cards,today(),theme);
    if(!items.length){listed('practice');return}
    const doc={title:theme||'My puzzles',folder:'From my games',chapters:items.map(x=>x.c)};
    train(doc,checkPuzzle(items,training.complete));
  }
  function practice(container){
    const cards=personalCards();
    if(!cards.length)return;
    const box=add(container,'div','','panel141');
    add(box,'strong','My puzzles','heading141');
    const due=cards.filter(c=>Number.isInteger(c.dueDay)&&c.dueDay<=today()).length;
    add(box,'p',due+' due · '+cards.filter(c=>!c.solved).length+' new · '+cards.filter(c=>c.repetitions===4).length+' mastered');
    add(box,'small','Play up to five positions from your reviews. Solve each continuation to advance your recall schedule.');
    const line=row(box),topics=[...new Set(cards.map(c=>c.theme).filter(Boolean))];
    const field=select(line,'Puzzle theme',[['','All themes'],...topics.map(t=>[t,t])],'',()=>{});
    button(line,'Start my puzzles',()=>puzzles(field.value),'primary');
  }
  async function checkBook(detail){
    const {rows,all,source}=detail,side=rows[0]?.side,job=++ticket;
    const host=el('book141');host.replaceChildren();
    if(!side||window.inMatch)return;
    const line=row(host);
    add(line,'strong','Opening repertoire','heading141');
    if(personalCards().some(c=>c.source===source))button(line,'Puzzles from this game',()=>puzzles('',source));
    const status=add(host,'p','Checking your saved lines…');
    const docs=[];
    const local=storage('gm-lines');
    let partial=false;
    if(member){
      try{
        for(let offset=0;offset<120;offset+=30){
          const list=await cloud.list('mine','Repertoire',offset);
          const matches=list.filter(s=>(s.folder||'').trim().toLowerCase()==='repertoire');
          for(let i=0;i<matches.length;i+=4){
            if(job!==ticket||window.inMatch)return;
            const results=await Promise.allSettled(matches.slice(i,i+4).map(s=>cloud.get(s.id)));
            for(const r of results){
              if(r.status==='fulfilled'&&r.value.doc)docs.push(r.value.doc);
              else partial=true;
            }
          }
          if(list.length<30)break;
        }
      }catch{partial=true}
    }
    if(job!==ticket||window.inMatch)return;
    if(partial){
      status.textContent='Could not check all your saved studies. Reconnect to compare this game.';
      button(row(host),'Retry comparison',()=>checkBook(detail));return;
    }
    const book=bookIndex(Array.isArray(local)?local:[],docs,side);
    const actions=row(host);
    const {first,back,matched}=compareOpening(book,all,side);
    if(first){
      const {i,m,own,options,name}=first;
      const turn=m.number+' '+m.san;
      status.textContent=(own?'You departed from your preparation at ':'Your opponent took a different line at ')+turn+
        '. Saved in '+name+' · '+options.slice(0,6).join(', ')+(options.length>6?' and '+(options.length-6)+' more':'')+
        (back>=0?'. Back in preparation at '+all[back].number+' '+all[back].san+'.':'.');
      button(actions,'See the move',()=>window.jump85(i));
      if(own)button(actions,'Practice the position',()=>train(bookQuiz(first)),'primary');
    }else{
      status.textContent=matched?'You matched '+matched+' saved '+(matched===1?'move':'moves')+'. No deviation found in covered positions.':
        book.size?'This opening is outside your saved positions.':'Save a study in the Repertoire folder to compare future games automatically.';
      button(actions,'Build repertoire',()=>listed('openings'));
    }
  }
  window.addEventListener('reviewCardsChanged',({detail})=>{
    queueMicrotask(history);checkBook(detail);
  });
  window.addEventListener('home84',()=>queueMicrotask(history));
  for(const event of ['identityChanged','liveStart','dailyMatchStarted125']){
    window.addEventListener(event,()=>{ticket++;el('book141').replaceChildren()});
  }
  el('myPuzzles141').onclick=()=>personalCards().length?puzzles():listed('practice');
  return {practice,report,path};
}
