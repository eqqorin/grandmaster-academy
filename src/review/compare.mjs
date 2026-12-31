import {put,button} from './charts.mjs';
import {scan,mark,colors} from './analysis.mjs';

// Multi-PV scores are mover-relative. Keep the same White POV as Game Review.
export function value(line,side){
  const n=line.value*(side==='w'?1:-1);
  if(line.kind==='mate')return (n<0?'−':'+')+'M'+Math.abs(n);
  return (n>0?'+':'')+(n/100).toFixed(2).replace('-','−');
}

export function comparison({rows,depth,output,valid}) {
  let controller;
  const cache=new Map();
  function stop(){
    controller?.abort();
    controller=null;
  }
  async function show(index){
    stop();
    controller=new AbortController();
    const {signal}=controller;
    const row=rows[index];
    const alive=()=>!signal.aborted&&valid()&&!document.hidden;
    output.textContent='Comparing legal moves with Crownforge…';
    try{
      if(!cache.has(index)){
        const {searchLines}=await import('../engine/engineAdapter.js');
        if(!alive())return;
        const result=await searchLines(row.fen,{
          depth:Number(depth),signal,
          review:{initialFen:rows[0].fen,past:rows.slice(0,index).map(r=>r.played)}
        });
        if(!alive())return;
        if(!result.complete||result.timedOut||!result.lines.length)throw Error('Incomplete');
        cache.set(index,result);
        if(cache.size>12)cache.delete(cache.keys().next().value);
      }
      const data=cache.get(index);
      const sorted=[...data.lines].sort((a,b)=>a.san[0].localeCompare(b.san[0]));
      output.replaceChildren();
      put(output,'b','Before '+mark(row)+' · Depth '+data.depth+' · Scores from White’s side');
      const list=put(output,'div',null,'cf-choices');
      const field=put(output,'label','Try a move for '+colors[row.side]);
      const pick=put(field,'select');
      pick.setAttribute('aria-label','Try a legal move');
      pick.onkeydown=e=>e.stopPropagation();
      for(const line of sorted)pick.add(new Option(line.san[0]+(line.pv[0]===row.played?' · played':''),line.pv[0]));
      const response=put(output,'div',null,'cf-response');
      const buttons=data.lines.slice(0,3).map(line=>button(list,
        line.san[0]+'  '+value(line,row.side),()=>choose(line.pv[0])));
      function choose(move){
        if(!alive())return;
        const line=data.lines.find(l=>l.pv[0]===move);
        if(!line)return;
        pick.value=move;
        buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(data.lines[i]===line)));
        response.replaceChildren();
        put(response,'b','#'+line.rank+' of '+data.lines.length+' · '+value(line,row.side));
        put(response,'div',line.san.join('  '));
        put(response,'span',scan(row,move));
      }
      pick.onchange=()=>choose(pick.value);
      choose(row.played);
    }catch{
      if(!alive())return;
      output.replaceChildren();
      put(output,'span','Crownforge could not verify every line at this depth. ');
      button(output,'Retry',()=>{if(alive())void show(index)});
    }
  }
  return {show,stop};
}
