import {ask,tier} from './client.js';
const node=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});

export function reviewPanel(host, points, rating, jump) {
  host.replaceChildren();
  host.hidden=!points.length;
  if(!points.length)return;
  const picker=document.createElement('select');
  picker.setAttribute('aria-label','Critical move');
  for(const [i,d] of points.entries()){
    const move=d.pvSan.played.split(' ').slice(0,2).join(' ');
    picker.add(new Option(move+' · '+d.classification.replace('MissedWin','Missed win'),i));
  }
  const button=node('button','Ask AI Coach Why');
  button.type='button';
  const text=node('p',''),lines=node('div','');
  const controls=node('div','');
  text.setAttribute('role','status');
  controls.append(picker,button);
  host.append(controls,text,lines);
  let responses, status='';
  function draw(){
    const i=picker.selectedIndex,d=points[i];
    const result=responses?.[i];
    text.textContent=result?.takeaway||status;
    lines.replaceChildren();
    for(const [label,line] of [['Played',d.pvSan.played],['Best',d.pvSan.best]]){
      const row=node('p','');
      row.append(node('strong',label+'  '),line);
      lines.append(row);
    }
  }
  picker.onchange=()=>{draw();jump?.(points[picker.selectedIndex].ply)};
  button.onclick=async()=>{
    const point=points[picker.selectedIndex];
    jump?.(point.ply);
    if(responses)return draw();
    button.disabled=true;
    status='Reviewing the engine lines…';draw();
    try{
      const result=await ask({mode:'game_review',skillTier:tier(rating),points});
      if(!Array.isArray(result.points)||result.points.length!==points.length||
        result.points.some((r,i)=>r.playedMove!==points[i].playedMove||r.bestMove!==points[i].bestMove
          ||r.pvSan.best!==points[i].pvSan.best||r.pvSan.played!==points[i].pvSan.played))
        throw Error('The analysis has changed. Run Game Review again.');
      responses=result.points;
    } catch(e){status=e.message;}
    finally{button.disabled=false;draw();}
  };
  draw();
  return ply=>{
    const i=points.findIndex(d=>d.ply===ply);
    if(i>=0){picker.selectedIndex=i;draw();}
  };
}
