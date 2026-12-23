import {reviewRows,summarizeRows} from './analytics142.js';
import {lessonList,lessonDoc,startLesson} from './curriculum142.js';
import * as training from './training.js?v=123';

export const monday=day=>day-((day+3)%7);
const date=day=>new Date(day*86400000).toLocaleDateString(undefined,{month:'short',day:'numeric',timeZone:'UTC'});
const byId=id=>lessonList.find(l=>l.id===id);
const title={mates:'Finish the attack',defense:'Meet threats',hanging:'Spot loose pieces',tactics:'Create two threats',opening:'Develop with purpose',endgame:'Convert the ending'};
const focusTracks={mates:['mateIn1','mateIn2','mateIn3'],defense:['defensiveMove','quietMove'],hanging:['hangingPiece','pin'],tactics:['fork','discoveredAttack','skewer'],opening:['opening'],endgame:['pawnEndgame','rookEndgame','endgame']};
const cue={
  mates:'Before taking material, check whether the king has an escape, a block or a capture.',
  defense:'Before committing, name your opponent’s strongest reply. Look for a move that answers it.',
  hanging:'After each move, check which piece has lost its last defender.',
  tactics:'Look for two targets that can be attacked with one move. Check the strongest reply.',
  opening:'Before moving a piece twice, look for an undeveloped piece that can help control the center.',
  endgame:'Count the remaining pawn moves on both sides before trading pieces.'
};
export function assess(records,today,rating){
  const rows=reviewRows(records,today),week=monday(today);
  const now=summarizeRows(rows.filter(({r})=>r.day>=week));
  const prior=summarizeRows(rows.filter(({r})=>r.day>=week-7&&r.day<week));
  const recent=rows.filter(({r})=>r.day>=today-27).slice(0,20),s=summarizeRows(recent);
  const options=[];
  const repeat=games=>Math.min(2,Math.max(0,games-1)*.7);
  const validPair=(pair,n)=>Array.isArray(pair)&&pair.length===2&&
    pair.every(x=>Number.isSafeInteger(x)&&x>=0)&&pair[1]<=pair[0]&&pair[0]<=n;
  const tacticalGames=key=>recent.filter(({r})=>validPair(r.coach99?.[key],r.all.n)&&r.coach99[key][1]>0).length;
  function candidate(focus,priority,text,affected,opportunities){
    options.push({focus,priority,text:text+(affected>=2?" Observed in "+affected+" different reviews.":""),affected,opportunities});
  }
  const {mate,capture,check}=s.tactics;
  if(mate.missed){
    const affected=tacticalGames('mate');
    // A missed mate is high value but a lone miss shouldn't automatically
    // displace a pattern supported by numerous independent games.
    candidate('mates',6+2*mate.missed/mate.available+repeat(affected),
      'You missed '+mate.missed+' of '+mate.available+' immediate mates.',affected,mate.available);
  }
  for(const [focus,key,metric,label] of [['hanging','capture',capture,'recommended captures'],['tactics','check',check,'recommended checks']]){
    if(!metric.missed)continue;
    const affected=tacticalGames(key);
    const strength=Math.min(1,metric.available/6)*Math.min(1,affected/2);
    candidate(focus,4+3*metric.missed/metric.available*(.4+.6*strength)+repeat(affected),
      'You missed '+metric.missed+' of '+metric.available+' '+label+'.',affected,metric.available);
  }
  if(s.blunders){
    const affected=recent.filter(({r})=>r.blunders>0).length;
    candidate('defense',3+Math.min(4,s.per100/3)+repeat(affected),
      s.blunders+' blunder'+(s.blunders===1?'':'s')+' across '+s.moves+' reviewed moves.',affected,s.moves);
  }
  for(const k of ['opening','endgame']){
    const phaseValid=r=>Number.isInteger(r[k]?.n)&&r[k].n>0&&r[k].n<=r.all.n&&
      Number.isFinite(r[k].score)&&r[k].score>=0&&r[k].score<=100;
    const relevant=recent.filter(({r})=>phaseValid(r));
    const n=relevant.reduce((total,{r})=>total+r[k].n,0);
    const affected=relevant.filter(({r})=>r[k].score+5<r.all.score).length;
    if(n>=8&&s[k]!=null&&s[k]+5<s.accuracy)candidate(k,4+Math.min(5,(s.accuracy-s[k])/5)+repeat(affected),
      'Your '+k+' accuracy was '+s[k]+'% across '+n+' moves, compared with '+s.accuracy+'% overall.',affected,n);
  }
  const fallback=rating<700?'hanging':rating<1200?'tactics':rating<1600?'opening':'endgame';
  const ranked=options.sort((a,b)=>b.priority-a.priority||b.affected-a.affected||b.opportunities-a.opportunities);
  const target=ranked[0]||{focus:fallback,text:s.games?'No clear recurring miss yet. Try a skill near your current level.':'Start with a short check at your level. Review a game to personalize next week’s plan.'};
  return {now,prior,sample:s.games,week,focus:target.focus,reason:target.text,candidates:ranked.map(({focus,affected,opportunities})=>({focus,affected,opportunities}))};
}
// Six unseen quiz positions come from other lessons in the same skill group.
// Alternate which half is used for the opening and closing checks every week.
export function schedule(focus,rating,week,progress={}){
  const tracks=focusTracks[focus]||focusTracks.tactics;
  const options=lessonList.filter(l=>tracks.includes(l.focus));
  const cost=l=>Math.abs(rating-l.rating)+(l.part?100:0);
  const ranked=options.sort((a,b)=>cost(a)-cost(b));
  const train=ranked.slice().sort((a,b)=>(cost(a)+(progress[a.id]?.[4]?700:0))-(cost(b)+(progress[b.id]?.[4]?700:0)));
  const one=train[0],two=train.find(l=>l.id!==one.id&&l.studyId!==one.studyId);
  const others=ranked.filter(l=>![one.id,two.id].includes(l.id));
  const rotate=Math.floor(week/7)%Math.min(4,others.length-2);
  const tests=others.slice(rotate,rotate+3).map(o=>o.id);
  return {week,focus,lessons:[one.id,two.id],tests};
}
export function checkpoint(plan,stage){
  const part=(Math.floor(plan.week/7)+stage)%2;
  const chapters=plan.tests.map((id,i)=>{
    const c=lessonDoc(id).chapters[(i+part)%2];
    const solution=c.root.kids[0];
    const next=solution.kids[0]?.san;
    c.title='Position '+(i+1)+' · '+(c.fen.split(' ')[1]==='w'?'White':'Black');
    if(plan.focus!=='opening')c.root.question='Find the strongest move. Check the opponent’s reply before deciding.';
    if(next&&!solution.note?.includes(next))solution.note=(solution.note||'')+' One continuation is '+next+'.';
    solution.kids=[];
    return c;
  });
  return {title:stage?'Weekly follow-up':'Weekly assessment',folder:'Weekly coaching',chapters};
}
export function grade(doc,finish,existing=[],update=()=>{}){
  const scores=[...existing];
  let index=0,recorded=false,message;
  return a=>{
    const i=index,c=doc.chapters[i];
    if(!c||i!==a.chapterIndex||a.fen!==c.fen||!c.root.kids.some(k=>a.san===k.san))return;
    if(i===scores.length){
      scores.push(a.success===true?1:0);
      if(scores.length<doc.chapters.length)update([...scores]);
    }
    if(!a.attempt)index++;
    if(i===doc.chapters.length-1){
      const total=scores.reduce((a,b)=>a+b,0);
      if(!recorded){message=finish(total,[...scores]);recorded=true}
      return message;
    }
  };
}
export function keep(weeks,plan){return [plan,...weeks.filter(x=>x.week!==plan.week)].sort((a,b)=>b.week-a.week).slice(0,12)}
const valid=p=>p&&Object.hasOwn(title,p.focus)&&Number.isInteger(p.week)&&Array.isArray(p.lessons)&&p.lessons.length===2&&Array.isArray(p.tests)&&p.tests.length===3&&[...p.lessons,...p.tests].every(byId)&&['beforeDetail','afterDetail'].every(k=>p[k]==null||Array.isArray(p[k])&&p[k].length<=3&&p[k].every(x=>x===0||x===1));
export function mountWeekly(host,{train,day,get,save,button,add,row}){
  host.replaceChildren();
  const rating=Number(get('rating',800))||800;
  const data=assess(get('memory85',[]),day,rating);
  const weeks=training.weeklyResults142?.()??get('weekly142',[]);
  const history=Array.isArray(weeks)?weeks.filter(valid):[];
  const last=history.find(x=>x.week===data.week-7);
  const active=history.find(x=>x.week===data.week);
  const progress=training.curriculumProgress142?.()??get('curriculum142',{});
  let pick=data.focus;
  if(last?.after!=null&&last.after<2&&!data.sample)pick=last.focus;
  const plan=active||schedule(pick,rating,data.week,progress);
  const {week,focus,lessons}=plan;
  const evidence=active?.reason||((pick===data.focus?data.reason:'Repeat last week’s focus after a difficult follow-up.')+
    (data.sample?' Based on '+data.sample+' recent '+(data.sample===1?'review':'reviews')+'.':''));
  const write=p=>{
    if(window.inMatch||monday(Math.floor(Date.now()/86400000))!==week)return false;
    const next=keep(history,{...p,reason:evidence});
    if(training.weeklyResults142)training.weeklyResults142(next);else save('weekly142',next);
    return true;
  };
  const head=row(host);
  add(head,'strong','Weekly coaching','heading141');
  add(head,'small',date(week)+' – '+date(week+6)+' · UTC');
  add(host,'strong',title[focus],'focus142');add(host,'p',evidence);
  if(plan.before!=null)add(host,'small','Starting check '+plan.before+'/3'+(plan.after!=null?' · Follow-up '+plan.after+'/3':''));
  const completed=lessons.map(id=>progress[id]?.[5]>=week&&progress[id][5]<=day);
  const first=plan.before!=null,final=plan.after!=null;
  const finished=data.now.games-data.now.results['?'],reviewed=finished>0;
  const actions=[
    ['Starting check','Three positions · First attempts count',first,()=>run(0)],
    ...lessons.map((id,i)=>[byId(id).title,byId(id).level+' · Complete without help',completed[i],()=>startLesson(id,(doc,cb)=>train(doc,cb,'coach'))]),
    ['Apply it in a game',reviewed?finished+' reviewed this week':'Review a completed game as your side',reviewed,()=>page('gameReview')],
    ['Follow-up check','Three different positions in the same skill',final,()=>run(1)]
  ];
  function run(stage){
    if(stage&&(!first||!completed.every(Boolean)))return;
    const doc=checkpoint(plan,stage);
    const key=stage?'after':'before',detail=key+'Detail';
    train(doc,grade(doc,(score,results)=>{
      if(plan[key]!=null)return 'Practice only. Your first score of '+plan[key]+'/3 stands.';
      const saved=write({...plan,[key]:score,[key+'Detail']:results});
      return saved?'Score '+score+'/3. Return to Weekly coaching for your next step.':'A new week has started. Open Weekly coaching for your new plan.';
    },plan[detail],partial=>write({...plan,[detail]:partial})),'coach');
  }
  const partial=plan[first?'afterDetail':'beforeDetail'];
  if(partial?.length&&partial.length<3)add(host,'p',partial.length+' of 3 first attempts saved. Replaying those positions won’t change their scores.');
  const details=add(host,'details');
  const done=actions.filter(a=>a[2]).length;
  add(details,'summary','View training plan · '+done+' of '+actions.length+' complete');
  add(details,'p',cue[focus]);
  const next=actions.find(a=>!a[2]);
  if(next){
    const quick=row(host);details.before(quick);
    button(quick,first?'Continue · '+next[0]:'Start weekly assessment',next[3],'primary');
  }
  for(const [i,[name,label,done,act]] of actions.entries()){
    const item=add(details,'div','','weekStep142');
    const description=add(item,'div');
    add(description,'strong',(done?'✓ ':i+1+'. ')+name);add(description,'small',label);
    const b=button(item,done?'Repeat':i===3?'Review':i===4?'Check':'Start',act);
    if((i===1||i===2)&&!first){
      b.disabled=true;description.lastChild.textContent='Complete the starting check first.';
    }
    if(i===4&&(!completed.every(Boolean)||!first)){
      b.disabled=true;description.lastChild.textContent='Finish your starting check and both lessons to unlock.';
    }
  }
  if(final){
    add(host,'p',plan.after===3?'Clean finish. Look for the same pattern in your next game.':
      'Keep practicing '+title[focus].toLowerCase()+'. Missed on the follow-up · '+(plan.afterDetail||[]).flatMap((x,i)=>x?[]:[i+1]).join(', ')+'.');
    button(row(host),'Review follow-up',()=>run(1));
  }
  const summary=add(host,'details');add(summary,'summary','Weekly assessment history');
  if(data.now.games>=2&&data.prior.games>=2){
    add(summary,'p','Last week → this week · Accuracy '+data.prior.accuracy+'% → '+data.now.accuracy+'%. Blunders per 100 moves '+data.prior.per100+' → '+data.now.per100+'.');
  }else add(summary,'p','Review two games in both weeks to compare your game accuracy and blunders.');
  for(const v of history)add(summary,'p',date(v.week)+' · '+title[v.focus]+' · '+(v.before??'—')+'/3 → '+(v.after??'—')+'/3');
  add(summary,'small','Weeks start Monday UTC. Assessments record first attempts. These short checks measure practice performance, not a rating. The last 12 weeks are retained. New plans use up to 20 reviews from the previous 28 days.');
}

