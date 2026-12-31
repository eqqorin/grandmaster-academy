import {ask,tier} from '../src/coaching/client.js';

export function progressiveHints(tools){
  const button=document.createElement('button'),note=document.createElement('p');
  button.type='button';
  button.id='gmaHint';
  note.id='gmaHintText';
  note.setAttribute('role','status');
  tools.after(button,note);
  let fen,level,serial=0;
  function reset(position){
    serial++;
    fen=position;
    level=0;
    note.replaceChildren();
    button.textContent='Get Progressive Hint';
    button.disabled=false;
    button.hidden=!position;
  }
  reset();
  button.onclick=async()=>{
    if(!fen||button.disabled||level>=3)return;
    const run=serial,next=level+1;
    button.disabled=true;
    note.textContent='Checking this position…';
    try{
      const answer=await ask({mode:'comeback_hint',fen,level:next,skillTier:tier(window.academyHome84?.rating)});
      if(run!==serial)return;
      if(answer.level!==next||!answer.hint)throw Error('Hint unavailable.');
      level=next;
      note.textContent='Hint '+level+' of 3 · '+answer.hint;
      if(level===3){
        const line=document.createElement('strong');
        line.textContent='Engine line · '+answer.pvSan;
        note.append(document.createElement('br'),line);
        button.hidden=true;
      }else button.textContent=level===2?'Reveal move and line':'Get Progressive Hint';
    }catch(e){
      if(run===serial)note.textContent=e.message;
    }finally{if(run===serial)button.disabled=false;}
  };
  return reset;
}
