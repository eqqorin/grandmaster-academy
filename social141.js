import {community} from './sync140.js?v=141';
import {project,publishable} from './config.js?v=warm1';

const add=(parent,tag,text='',cls='')=>{
  const n=document.createElement(tag);n.textContent=text;
  if(cls)n.className=cls;parent.append(n);return n;
};
const row=p=>add(p,'div','','row140');
const status=p=>{const n=add(p,'small','','message140');n.setAttribute('role','status');return n};
function btn(parent,text,fn){
  const n=add(parent,'button',text);n.type='button';n.onclick=fn;return n;
}
function moderation(line,item,refresh){
  const message=status(line);
  async function decide(action){
    line.inert=true;
    try{await community(action,{ticket:item.ticket});await refresh()}
    catch(e){message.textContent=e.message}
    finally{line.inert=false}
  }
  if(refresh.pending)btn(line,'Approve review',()=>decide('approve'));
  btn(line,'Remove review',()=>decide('decline'));
}
export function moderateReviews(parent){
  const box=add(parent,'div','','social141');
  const refresh=async()=>{
    box.replaceChildren();
    add(box,'strong','Reviews awaiting approval');
    const message=status(box);message.textContent='Checking reviews…';
    try{
      const items=await community('queue');
      message.textContent=items.length?'':'No reviews awaiting approval.';
      for(const r of items){
        const entry=add(box,'article');
        add(entry,'strong',r.title+' · '+r.handle+' · '+r.stars+'/5');
        add(entry,'p',r.body);
        moderation(row(entry),r,refresh);
      }
    }catch(e){message.textContent=e.message}
  };
  refresh.pending=true;refresh();
}
export async function showTrends(parent,open){
  const box=add(parent,'div','','social141');
  const head=row(box);
  add(head,'strong','Trending this week');
  const msg=status(box);
  try{
    const items=await community('trends');
    if(!items.length){msg.textContent='Studies will appear here as players give them positive ratings.';return}
    const list=add(box,'div','','trending141');
    for(const r of items){
      const b=btn(list,r.title,async()=>{try{await open(r.id)}catch(e){msg.textContent=e.message}});
      add(b,'small',Number(r.average).toFixed(1)+' / 5 · '+r.recent+' this week · '+r.owner);
    }
    add(box,'small','Ranked by ratings above and below three stars over the last seven days.');
  }catch(e){msg.textContent=e.message}
}
function reviews(host,s){
  const box=add(host,'details','','reviews141');
  const summary=add(box,'summary','Ratings & reviews');
  const body=add(box,'div');
  let version=0;
  async function refresh(){
    const ticket=++version;
    body.replaceChildren();
    const message=status(body);message.textContent='Loading reviews…';
    try{
      const {total,average,mine,items}=await community('reviews',{id:s.id});
      if(!box.isConnected||ticket!==version)return;
      summary.textContent='Ratings & reviews · '+(total?Number(average).toFixed(1)+'/5 ('+total+')':'No ratings yet');
      message.textContent='';
      const save=async(action,args={})=>{
        body.inert=true;
        try{await community(action,{id:s.id,revision:s.revision,...args});await refresh()}
        catch(e){message.textContent=e.code==='moderation'?'Remove personal details, links or inappropriate language.':e.message}
        finally{body.inert=false}
      };
      if(s.record.role==='viewer'){
        if(mine)add(body,'p','Your rating · '+mine.stars+'/5 · '+({pending:'Awaiting moderation',approved:'Published',declined:'Declined'})[mine.status]);
        const form=add(body,'form'),fields=row(form);
        const rating=add(fields,'select');rating.setAttribute('aria-label','Rate this study');
        rating.add(new Option('Choose a rating',''));rating.required=true;
        for(let i=5;i>=1;i--)rating.add(new Option(i+' / 5',String(i)));
        rating.value=mine?.stars||'';
        const comment=add(form,'textarea');comment.rows=2;comment.maxLength=500;
        comment.setAttribute('aria-label','Review text');comment.placeholder='Optional feedback for other students';
        comment.value=mine?.body||'';
        add(form,'small','Your username and rating will be public. Written reviews appear after moderation. Leave out contact details.');
        const actions=row(form);
        add(actions,'button',mine?'Update rating':'Submit rating').type='submit';
        form.onsubmit=e=>{e.preventDefault();if(rating.value)save('rate',{stars:Number(rating.value),body:comment.value.trim()})};
      }
      if(mine)btn(row(body),'Withdraw my rating',()=>save('withdraw'));
      for(const r of items){
        const article=add(body,'article');add(article,'strong',r.handle+' · '+r.stars+'/5');add(article,'p',r.body);
        if(r.ticket)moderation(row(article),r,refresh);
      }
      btn(row(body),'Refresh reviews',refresh);
    }catch(e){message.textContent=e.message;btn(row(body),'Retry',refresh)}
  }
  refresh();
}

// A websocket message only requests a fresh, authorized RPC read. No chess
// position, participant name, or document is sent to the broadcast channel.
export function connectBoard(id,signal){
  const topic='realtime:study141-'+id;
  let closed=false,ws,beat,retry,delay=1500;
  function connect(){
    if(closed)return;
    try{
      ws=new WebSocket(project.replace(/^https:/,'wss:')+'/realtime/v1/websocket?apikey='+encodeURIComponent(publishable)+'&vsn=1.0.0');
    }catch{return}
    let count=0,last=Date.now();
    const send=(topic,event,payload)=>{if(ws.readyState===1)ws.send(JSON.stringify({topic,event,payload,ref:String(++count)}))};
    ws.onopen=()=>{
      if(closed)return;
      send(topic,'phx_join',{config:{broadcast:{ack:false,self:false},presence:{enabled:false},postgres_changes:[],private:false}});
      beat=setInterval(()=>{
        if(Date.now()-last>50000)ws.close();
        else send('phoenix','heartbeat',{});
      },20000);
    };
    ws.onmessage=e=>{
      if(closed)return;
      let packet;try{packet=JSON.parse(e.data)}catch{return}
      if(packet?.event==='phx_reply'&&packet.payload?.status==='ok'){
        last=Date.now();
        if(packet.topic===topic){delay=1500;signal(true)}
      }
      if(packet?.topic!==topic)return;
      if(packet.event==='phx_error'||packet.event==='phx_close')ws.close();
      if(packet.event==='broadcast'&&packet.payload?.event==='refresh')signal(true);
    };
    ws.onclose=()=>{
      clearInterval(beat);
      if(!closed){signal(false);retry=setTimeout(connect,delay);delay=Math.min(45000,delay*2)}
    };
  }
  connect();
  return ()=>{closed=true;clearTimeout(retry);clearInterval(beat);ws?.close()};
}
export function watchStudy(host,s,changed,failed){
  let closed=false,leader=false,following=false,connected=false,pending=false,running=false;
  let next,sendTimer,pulse,tip,toggle,mode='',lastRead=0,writing=false,queued=false,lastCursor='';
  const shared=()=>s.record.status==='published'||s.record.members?.length||s.record.role!=='owner';
  const active=()=>!closed&&!s.conflict&&!document.hidden&&!window.inMatch;
  function schedule(ms){
    clearTimeout(next);
    if(!closed)next=setTimeout(read,Math.max(ms,lastRead+400-Date.now()));
  }
  function state(){
    if(!tip)return;
    toggle.textContent=s.record.role==='owner'?(leader?'Stop presenting':'Present board'):(following?'Stop following':'Follow board');
    tip.textContent=leader?'Presenting the current position':following?'Waiting for the presenter…':
      (connected?'Live updates on':'Checking for updates')+' · '+(s.record.role==='owner'?'Present to guide other players.':'Follow the owner’s board or explore independently.');
  }
  async function publish(){
    if(writing){queued=true;return}
    if(!leader||!active()||s.busy||s.dirty)return;
    const p=s.editor?.position();if(!p||p.practicing)return;
    writing=true;
    try{
      await community('lead',{id:s.id,revision:s.revision,index:p.index,history:p.history});
      if(!closed&&leader)tip.textContent='Presenting · '+p.chapter+' · '+(p.san||'Starting position');
    }catch(e){if(!closed&&leader)tip.textContent=e.message}
    finally{
      writing=false;
      if(!leader||closed)community('end',{id:s.id}).catch(()=>{});
      else if(queued){queued=false;s.broadcast()}
    }
  }
  function end(){
    clearInterval(pulse);clearTimeout(sendTimer);
    if(leader&&!writing)community('end',{id:s.id}).catch(()=>{});
    leader=following=false;lastCursor='';
  }
  s.broadcast=()=>{if(leader){clearTimeout(sendTimer);sendTimer=setTimeout(publish,360)}};
  function render(){
    if(closed)return;
    const current=s.record.role+'/'+s.record.status+'/'+Boolean(shared());
    if(current===mode){s.broadcast();return}
    mode=current;end();host.replaceChildren();tip=null;
    if(!shared())return;
    const panel=add(host,'div','','social141'),line=row(panel);
    toggle=btn(line,'',()=>{
      if(s.record.role==='owner'){
        if(leader)end();
        else{leader=true;publish();pulse=setInterval(publish,40000)}
      }else{
        following=!following;lastCursor='';if(following)schedule(0);
      }
      state();
    });
    tip=status(line);state();
    if(s.record.status==='published')reviews(panel,s);
  }
  async function read(){
    if(closed)return;
    if(running){pending=true;return}
    if(!active()||s.busy||s.dirty||!shared()){schedule(1400);return}
    running=true;lastRead=Date.now();
    const revision=s.revision;
    try{
      const {record,cursor}=await community('sync',{id:s.id,revision});
      if(closed||!active()||s.busy||revision!==s.revision)return;
      const position=s.editor?.position();
      if(record?.doc&&record.revision>revision){
        if(s.dirty||position?.practicing||record.role!==s.record.role||document.querySelector('.dialog140[open]')||
          document.activeElement?.matches('#edit140 input,#edit140 textarea,#edit140 select')){
          changed(record);return;
        }
        s.record=record;s.revision=record.revision;
        Object.assign(s.doc,record.doc);
        s.render(position);s.refresh();lastCursor='';
      }
      if(following&&!s.dirty&&!position?.practicing&&tip){
        if(cursor){
          const key=JSON.stringify(cursor);
          if(lastCursor!==key&&s.editor?.follow(cursor.index,cursor.history))lastCursor=key;
          tip.textContent='Following '+s.record.owner+' · '+(cursor.history.at(-1)||'Starting position');
        }else{tip.textContent='Waiting for the presenter…';lastCursor=''}
      }
    }catch(e){
      if(!closed) {
        if(['auth','access','active'].includes(e.code))failed(e);
        else if(tip)tip.textContent='Reconnecting to the shared board…';
      }
    }finally{
      running=false;
      if(!closed)schedule(pending?0:connected?12000:following?1500:4000);
      pending=false;
    }
  }
  const socket=connectBoard(s.id,online=>{if(closed)return;connected=online;state();schedule(100)});
  const resume=()=>{if(active()){schedule(0);s.broadcast()}};
  document.addEventListener('visibilitychange',resume);window.addEventListener('online',resume);
  s.social=render;render();schedule(200);
  return ()=>{
    closed=true;end();socket();clearTimeout(next);host.replaceChildren();
    document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume);
  };
}
