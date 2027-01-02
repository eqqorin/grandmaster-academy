import {comparison} from './compare.mjs';
import {guidance,scan,spoken} from './analysis.mjs';
import {cast,avatar,profile,tune,createEditor} from './avatars.mjs';
import {put,button} from './charts.mjs';

export function mountCoach({sheet,rows,rating,active,walk,pause,side,depth,shortcut,open}){
  const user=window.academyLocalProfile;
  const key='gm-review-coach:'+user;
  const valid=()=>user===window.academyLocalProfile&&active();
  let prefs=profile(),synth,current,index,view,step;
  try{if(user&&user!=='guest')prefs=profile(JSON.parse(localStorage.getItem(key)))}catch{}
  try{if(window.SpeechSynthesisUtterance)synth=window.speechSynthesis}catch{}
  const host=put(sheet,'section',null,'cf-coach');
  sheet.prepend(host);
  host.setAttribute('aria-label','Crownforge coach');
  const head=put(host,'div',null,'cf-head');
  const face=put(head,'span');
  const jump=button(shortcut,'',()=>{
    if(!valid())return;
    open('overview');
    host.scrollIntoView({block:'center'});
    host.focus({preventScroll:true});
  },'cf-shortcut');
  host.tabIndex=-1;
  const thumb=put(jump,'span');
  const info=put(head,'div');
  const name=put(info,'strong');
  const persona=put(info,'span');
  button(head,'Customize',()=>{if(valid()){pause();editor.open()}},'cf-config');
  const explanation=put(host,'p');
  const moves=put(host,'div',null,'cf-line');
  const actions=put(host,'div',null,'cf-actions');
  const output=put(host,'div',null,'cf-output');
  const notice=put(host,'div',null,'cf-notice');
  output.setAttribute('role','status');
  notice.setAttribute('role','status');
  const answers=new Map();
  let tab='',waiting=false,disposed=false;
  const comparisonPanel=comparison({rows,depth,output,valid});
  const compare=button(actions,'What if?',()=>toggle('compare'));
  const position=button(actions,'Threats',()=>toggle('scan'));
  const ask=button(actions,'Ask AI',()=>toggle('ai'));
  ask.title='Send just this position, move and skill tier to GM Academy for an explanation';
  const play=button(actions,'Listen',()=>{
    if(current)return stop();
    const extra=tab==='compare'?output.querySelector('.cf-response')?.innerText:output.innerText;
    speak(spoken([explanation.textContent,extra].filter(Boolean).join(' ')),prefs,notice);
  });
  if(!synth)play.hidden=true;

  function stop(){
    const old=current;
    current=null;
    if(old)try{synth.cancel()}catch{}
    play.textContent='Listen';
  }
  function speak(text,p,message){
    if(!valid()||document.hidden||!synth)return;
    stop();pause();
    message.textContent='';
    const fail=()=>{stop();message.textContent='Voice unavailable. Try a different English voice.'};
    try{
      const speech=new SpeechSynthesisUtterance(text);
      current=speech;
      tune(speech,p,synth);
      if(message===notice)play.textContent='Stop';
      speech.onend=()=>{if(current===speech){current=null;play.textContent='Listen'}};
      speech.onerror=()=>{if(current===speech)fail()};
      synth.speak(speech);
    }catch{fail()}
  }
  const editor=createEditor({get:()=>prefs,synth,speak,stop,save(p){
    if(!valid())return;
    prefs=p;
    draw();
    if(user&&user!=='guest')try{localStorage.setItem(key,JSON.stringify(p))}
    catch{notice.textContent='Preferences could not be saved on this device.'}
  }});
  function hide(){
    stop();editor.close();comparisonPanel.stop();
    if(tab){
      tab='';
      detail();
    }
  }
  const events=new AbortController();
  for(const event of ['liveStart','pagehide','identityChanged','gmaReviewReset'])
    window.addEventListener(event,hide,{signal:events.signal});
  window.addEventListener('visit',e=>{if(e.detail!=='gameReview')hide()},{signal:events.signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)hide()},{signal:events.signal});

  function showAnswer(text,r){
    output.replaceChildren();
    put(output,'span',text);
    const challenge=[
      'Step through the best line one move at a time. What changes for the opponent?',
      'Use Threats to check for immediate counterplay before you commit.',
      'Open What if? and compare the score of '+r.san+' with the top candidates.',
      r.line[1]?'Hide the line and predict the reply to '+r.best+'. Can you find it?':'Try the position again without hints.'
    ];
    put(output,'div',challenge[prefs.style]);
  }
  async function askAI(i){
    if(!valid()||waiting||disposed)return;
    const r=rows[i];
    waiting=true;
    ask.disabled=true;
    output.textContent='Checking this position…';
    let text='';
    try{
      const {ask,tier}=await import('../coaching/client.js');
      if(!valid()||disposed)return;
      const result=await ask({mode:'game_review',skillTier:tier(rating),points:[{fen:r.fen,playedMove:r.played}]});
      const point=result?.points?.[0];
      if(point?.playedMove!==r.played||point.bestMove!==r.bestU||typeof point.takeaway!=='string'){
        text='The second search returned a different line. Keep the Crownforge line above for this review.';
      }else{
        text=point.takeaway;
        answers.set(i,text);
      }
    }catch{
      text='AI feedback is unavailable. The engine explanation and threat check still work.';
    }finally{
      waiting=false;
      ask.disabled=false;
      if(!disposed&&valid()&&index===i&&tab==='ai'){
        if(answers.has(i))showAnswer(text,r);
        else output.textContent=text;
      }
    }
  }
  function toggle(next){
    if(!valid())return;
    stop();
    tab=tab===next?'':next;
    detail();
  }
  function detail(){
    comparisonPanel.stop();
    output.replaceChildren();
    compare.setAttribute('aria-pressed',String(tab==='compare'));
    position.setAttribute('aria-pressed',String(tab==='scan'));
    ask.setAttribute('aria-pressed',String(tab==='ai'));
    const r=rows[index];
    if(tab==='compare')void comparisonPanel.show(index);
    else if(tab==='scan'){
      for(const move of new Set([r.played,r.bestU])){
        const line=put(output,'div');
        put(line,'b','After '+(move===r.played?r.san:r.best)+'  ');
        put(line,'span',scan(r,move));
      }
    }else if(tab==='ai'){
      if(answers.has(index))showAnswer(answers.get(index),r);
      else void askAI(index);
    }
  }
  function draw(){
    const r=rows[index];
    if(!r)return;
    stop();
    notice.textContent='';
    avatar(face,prefs);avatar(thumb,prefs);
    name.textContent=prefs.portrait===4?prefs.name||'My coach':cast[prefs.portrait].name;
    persona.textContent=cast[prefs.style].style;
    jump.setAttribute('aria-label','Review with '+name.textContent);
    explanation.textContent=guidance(r,prefs.style,view,step);
    moves.replaceChildren();
    const winner=(r.bestMate>0)===(r.side==='w')?'White':'Black';
    put(moves,'span',r.bestMate?winner+' mates in '+Math.abs(r.bestMate)+' · Best line':'Best line');
    (r.bestMate?r.line:r.line.slice(0,6)).forEach((san,k)=>{
      const b=button(moves,san,()=>{if(valid())walk(index,k)});
      b.setAttribute('aria-label','Show line step '+(k+1)+', '+san);
      if(view==='best'&&k===Math.max(0,step))b.setAttribute('aria-current','step');
    });
    detail();
  }
  return {
    describe(i,mode,branch){
      if(i===index&&mode===view&&step===branch)return;
      if(i!==index || mode!=='played')tab='';
      index=i;view=mode;step=branch;draw();
    },
    voice(speech){
      stop();
      tune(speech,prefs,synth);
      if(view==='played'&&rows[index]){
        const r=rows[index];
        speech.text='Move '+r.turn+'. '+(r.side===side?'You':'Your opponent')+' played '+spoken(r.san)+'. '+r.label+'. '+spoken(explanation.textContent);
      }
    },
    hide,clear(){disposed=true;events.abort();hide();editor.destroy();host.remove();jump.remove()}
  };
}
