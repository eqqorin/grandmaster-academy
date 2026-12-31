import {colors,mark,signed,summarize} from './analysis.mjs';

export function put(parent,tag,text,cls) {
  const el=document.createElement(tag);
  if(text!=null)el.textContent=text;
  if(cls)el.className=cls;
  parent.append(el);
  return el;
}
export function button(parent,text,click,cls) {
  const el=put(parent,'button',text,cls);
  el.type='button';
  el.onclick=click;
  return el;
}
function shape(parent,tag,attributes) {
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,val] of Object.entries(attributes))el.setAttribute(k,val);
  parent.append(el);
  return el;
}
const gold='#f6ca77',blue='#8bc8fa',coral='#ff8979';
const metrics=['Evaluation','Material','Move loss','Clocks'];
const labels=['White above · Black below','Material points · White above','Centipawns · White gold, Black blue','Time left · White gold, Black blue'];

export function timeline(stage,points,select,active) {
  const root=put(stage,'section',null,'lens graph288 cf-chart');
  const caption=put(root,'div',null,'cf-caption');
  const metric=put(caption,'select');
  metric.setAttribute('aria-label','Graph type');
  metric.onkeydown=e=>e.stopPropagation();
  metrics.forEach((label,i)=>{
    const option=new Option(label,String(i));
    option.disabled=i===3&&!points.some(p=>p.clock) || i===2&&!points.some(p=>p.cp!=null);
    metric.add(option);
  });
  const label=put(caption,'span');
  const plot=put(root,'div',null,'cf-plot');
  const svg=shape(plot,'svg',{viewBox:'0 0 600 72',preserveAspectRatio:'none','aria-hidden':true});
  const slider=put(plot,'input');
  Object.assign(slider,{type:'range',min:'1',max:String(points.length),step:'1'});
  slider.onkeydown=e=>e.stopPropagation();
  let frame,index=0,cursor,dot,mode,scale;
  const x=i=>points.length===1?300:6+588*i/(points.length-1);
  const y=p=>[36-32*Math.tanh(p.evaluation/4),36-31*p.balance/scale,
    68-62*p.cp/scale,68-62*p.seconds/scale][mode];
  const ink=p=>p.row.side==='w'?gold:blue;
  function update(i) {
    index=i;
    const p=points[i];
    const value=[p.row.afterText,signed(p.balance)+' pts',p.cp==null?'—':p.cp+' cp',p.clock||'—'][mode];
    label.textContent=mark(p.row)+'  ·  '+value;
    slider.value=String(i+1);
    slider.setAttribute('aria-valuetext',label.textContent+' · '+labels[mode]);
    cursor.setAttribute('x1',x(i));cursor.setAttribute('x2',x(i));
    dot.setAttribute('cx',x(i));
    dot.setAttribute('cy',y(p)||0);
    dot.setAttribute('visibility',mode===2&&p.cp==null||mode===3&&!p.clock?'hidden':'visible');
  }
  function draw(){
    svg.replaceChildren();
    mode=+metric.value;
    metric.title=labels[mode];
    slider.setAttribute('aria-label','Jump to move by '+metrics[mode].toLowerCase());
    slider.title=labels[mode];
    scale=Math.max(1,...points.map(p=>mode===1?Math.abs(p.balance):mode===2?p.cp||0:p.seconds||0));
    const base=mode<2?36:69;
    const line=(pts,color,width=2)=>shape(svg,'polyline',{points:pts.join(' '),fill:'none',stroke:color,
      'stroke-width':width,'stroke-linejoin':'round','vector-effect':'non-scaling-stroke'});
    line(['0,'+base,'600,'+base],'#888680',1);
    if(mode<2){
      const coords=points.map(p=>x(p.i)+','+y(p));
      shape(svg,'polygon',{points:[x(0)+',36',...coords,x(points.length-1)+',36'].join(' '),fill:gold,opacity:.15});
      line(coords,gold);
      for(const p of points.filter(p=>p.row.needsReview))
        shape(svg,'circle',{cx:x(p.i),cy:y(p),r:4,fill:coral});
    }else if(mode===2){
      const width=Math.min(26,500/points.length);
      for(const p of points)if(p.cp!=null)
        shape(svg,'rect',{x:x(p.i)-width/2,y:y(p),width,height:69-y(p),fill:ink(p),rx:1});
    }else {
      for(const side of ['w','b']){
        let prev;
        for(const p of points.filter(p=>p.row.side===side)){
          if(p.clock){
            if(prev?.clock)line([x(prev.i)+','+y(prev),x(p.i)+','+y(p)],ink(p));
            shape(svg,'circle',{cx:x(p.i),cy:y(p),r:3,fill:ink(p)});
          }
          prev=p;
        }
      }
    }
    cursor=shape(svg,'line',{y1:0,y2:72,stroke:'#fff','stroke-width':1.4,'vector-effect':'non-scaling-stroke'});
    dot=shape(svg,'circle',{r:5,fill:'#fff',stroke:'#161510','stroke-width':1.5});
    update(index);
  }
  const legend=put(root,'div',null,'cf-legend');
  function render(){
    draw();
    legend.textContent=labels[mode]+(mode<2?' · Coral marks flagged moves':'');
  }
  metric.onchange=render;
  slider.oninput=()=>{
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{if(active()&&root.isConnected)select(+slider.value-1,false)});
  };
  render();
  return {caption,update,clear(){cancelAnimationFrame(frame);root.remove()}};
}

const percent=n=>n==null?'—':n.toFixed(1)+'%';
export function statistics(sheet,points,ranked,select,depth){
  const stats=put(sheet,'section',null,'cf-stats');
  const sides=['w','b'];
  const players=sides.map(side=>summarize(points,side));
  const title=put(stats,'div',null,'cf-flex');
  put(title,'strong','Game stats');
  put(title,'span','Crownforge · Depth '+depth);
  const table=put(stats,'table');
  table.setAttribute('aria-label','Game statistics by color');
  const tr=table.createTHead().insertRow();
  for(const s of ['Performance','White','Black'])put(tr,'th',s).scope='col';
  const body=table.createTBody();
  const add=(name,format)=>{
    const row=body.insertRow();
    put(row,'th',name).scope='row';
    for(const p of players)put(row,'td',p.moves?format(p):'—');
  };
  add('Accuracy',p=>percent(p.accuracy));
  add('Top choices',p=>p.decisions?p.best+' / '+p.decisions:'—');
  add('Avg. loss (cp)',p=>p.loss==null?'—':Math.round(p.loss));
  add('Flagged moves',p=>p.flagged);
  add('Checks',p=>p.checks);
  add('Captures',p=>p.captures);
  if(players.some(p=>p.clocks))add('At or below 30s',p=>p.clocks?p.low+' / '+p.clocks:'—');
  put(stats,'strong','Accuracy by phase');
  for(const phase of ['Opening','Middlegame','Endgame']){
    const group=points.filter(p=>p.phase===phase);
    if(!group.length)continue;
    const heading=put(stats,'div',null,'cf-phase');
    put(heading,'span',phase);
    for(const side of sides){
      const {accuracy}=summarize(group,side);
      const col=put(heading,'div',null,'cf-bar');
      put(col,'span',colors[side]+' '+percent(accuracy));
      const bar=put(col,'div');
      put(bar,'i').style.width=(accuracy??0)+'%';
    }
  }
  put(stats,'strong','Turning points');
  if(!ranked.length)put(stats,'p','No flagged swings at this depth.');
  for(const {r,i} of ranked.slice(0,5)){
    const b=button(stats,'',()=>select(i),'cf-jump');
    put(b,'b',mark(r));put(b,'span',r.label);put(b,'span',r.beforeText+' → '+r.afterText);
  }
  const guide=put(stats,'details');
  put(guide,'summary','How the numbers work');
  put(guide,'p','Accuracy averages move grades. Top choices match the first engine line. Forced moves are excluded from both and from average loss. A pawn is 100 centipawns (cp). Mate scores are excluded from centipawn figures. Positive evaluations favor White. The graph compresses large evaluations.');
  put(guide,'p','Moves 1–10 count as the opening unless the remaining material already indicates an endgame. Material uses 1 for pawns, 3 for knights and bishops, 5 for rooks and 9 for queens. Clocks use only recorded PGN timestamps.');
  return stats;
}
