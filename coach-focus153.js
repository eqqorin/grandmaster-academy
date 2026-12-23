import {reviewRows,summarizeRows} from './analytics142.js';
import {assess} from './weekly142.js';
import {lessonReviews,recommendLesson} from './curriculum142.js';

const focusNames={mates:'Mate patterns',hanging:'Capture calculation',tactics:'Tactical calculation',defense:'Blunder prevention',opening:'Opening decisions',endgame:'Endgame conversion'};
const tactical={mates:'mate',hanging:'capture',tactics:'check'};
const count=n=>Number.isSafeInteger(n)&&n>=0;
const pct=n=>Number.isFinite(n)&&n>=0&&n<=100;
const fmt=n=>String(Math.round(n*10)/10);

// Only compare matched kinds of decisions in disjoint review windows.
// An engine-review sample is an observation, not a measured causal improvement.
export function focusMetric(focus,rows){
  let opportunities=0,outcome=0,games=0,kind='miss';
  for(const {r} of rows){
    let n=0,m=0;
    if(focus==='opening'||focus==='endgame'){
      const phase=r[focus];kind='accuracy';
      if(!count(phase?.n)||!pct(phase.score)||phase.n>r.all.n)continue;
      n=phase.n;m=n*phase.score/100;
    }else if(focus==='defense'){
      kind='blunders';n=r.all.n;m=r.blunders;
    }else{
      const pair=r.coach99?.[tactical[focus]];
      if(!Array.isArray(pair)||pair.length!==2)continue;
      [n,m]=pair;
    }
    if(!count(n)||n<=0||n>r.all.n||!Number.isFinite(m)||m<0||m>n)continue;
    if(kind!=='accuracy'&&!count(m))continue;
    games++;opportunities+=n;outcome+=m;
  }
  const minimum=kind==='miss'?5:kind==='accuracy'?15:20;
  return {games,opportunities,kind,rate:opportunities?100*outcome/opportunities:null,enough:games>=3&&opportunities>=minimum};
}
export function coachDailyPlan({records=[],cards=[],rating=800,today=Math.floor(Date.now()/86400000),choose=recommendLesson,reviews=lessonReviews}={}){
  rating=Number.isFinite(Number(rating))?Math.max(100,Math.min(3200,Number(rating))):800;
  const rows=reviewRows(records,today).filter(({r})=>r.day>=today-27).slice(0,20);
  const data=assess(records,today,rating),focus=data.focus,summary=summarizeRows(rows);
  const current=focusMetric(focus,rows.filter(({r})=>r.day>=today-13));
  const previous=focusMetric(focus,rows.filter(({r})=>r.day<today-13));
  const evidence=focusMetric(focus,rows);
  const pending=Array.isArray(cards)?cards.filter(c=>c&&typeof c.fen==='string'&&(!c.solved||Number.isInteger(c.dueDay)&&c.dueDay<=today)).length:0;
  const recommended=choose(focus,rating);
  const recall=recommended&&reviews(undefined,today).find(r=>r.ready&&r.lesson.focus===recommended.focus);
  const lesson=recall?.lesson||recommended;
  const lines=[focusNames[focus]+'.',data.reason];
  if(rows.length){
    lines.push('Based on '+rows.length+' reviewed game'+(rows.length===1?'':'s')+' and '+summary.moves+' moves in the last 28 days.');
    if(!evidence.enough)lines.push('Early sample: this is a starting focus, not a confirmed weakness.');
  }else lines.push('Review a completed game and choose your side to personalize the plan.');
  if(current.enough&&previous.enough){
    const metric=current.kind==='accuracy'?'move accuracy':current.kind==='blunders'?'blunders per 100 moves':'miss rate';
    const unit=current.kind==='blunders'?'':'%';
    lines.push('Recent 14 days: '+metric+' '+fmt(current.rate)+unit+' ('+current.opportunities+' decisions, '+current.games+' games); previous 14 days: '+fmt(previous.rate)+unit+' ('+previous.opportunities+' decisions, '+previous.games+' games). These are engine-review estimates, not proof of improvement.');
  }
  const secondary=data.candidates?.find(c=>c.focus!==focus&&c.affected>=3&&c.opportunities>=10);
  if(secondary)lines.push('Next focus: '+focusNames[secondary.focus]+' ('+secondary.affected+' different reviewed games). Keep today’s plan on one skill.');
  const practice=lesson?(recall?'Recall ':'Practice ')+lesson.title:'Choose a lesson near your current level.';
  lines.push('\nToday · 8 minutes\n3 min · '+practice+'\n3 min · '+(pending?'Retry one of your '+pending+' pending review position'+(pending===1?'':'s'):'Solve a fresh position on this theme')+' without hints.\n2 min · Explain the strongest reply before making your move.');
  return {focus,lesson:lesson?.id||null,recall:!!recall,pending,text:lines.join(' ')};
}
