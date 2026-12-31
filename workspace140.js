import {mountAcademyStudies,mountCurriculum,mountLessonReview,startLesson} from './curriculum142.js';
import {mountWeekly} from './weekly142.js';
import {mountAnalytics} from './analytics142.js';
import {today,get,save as save142} from './state84.js?v=84';
import {Chess} from './assets/chess.mjs';
import {cloud} from './sync140.js?v=141';
import {access} from './account.js?v=220';
import {logEvaluation} from './src/engine/evaluationLog.js';
import {watchStudy,showTrends,moderateReviews} from './social141.js';
import {learning} from './learn141.js?v=170';
import {books} from './books.js?v=65';
import {drills,decisionResults194} from './training.js?v=123';
import {chapter,parsePGN} from './studio-tree140.js';
import {classicBook,collections,repertoire,personalOnly} from './notebooks140.js';

const el=id=>(globalThis.academyViews ?? document).getElementById(id);
const hub=el('hub140'),edit=el('edit140'),classic=el('classic140');
const profile=window.academyLocalProfile||'guest',member=profile!=='guest';
const personalCards=()=>{
  const memory=storage('gm84:'+profile+':memory85');
  return personalOnly(drills(100),Array.isArray(memory)?memory:[]);
};
const prefix='gm140:'+profile+':draft:';
const add=(parent,tag,text='',cls='')=>{
  const n=document.createElement(tag);n.textContent=text;
  if(cls)n.className=cls;parent.append(n);return n;
};
const row=parent=>add(parent,'div','','row140');
const button=(p,t,fn,cls='')=>{
  const b=add(p,'button',t,cls);b.type='button';b.onclick=fn;return b;
};
const field=(p,label,value='',length=120)=>{
  const f=add(p,'input');f.placeholder=label;f.setAttribute('aria-label',label);
  f.value=value;f.maxLength=length;return f;
};
function status(p){const n=add(p,'small','','message140');n.setAttribute('role','status');return n}
function storage(key){
  try{return JSON.parse(localStorage.getItem(key))}catch{return null}
}
function erase(key){try{localStorage.removeItem(key)}catch{}}
function report(error){return error?.message||'Please reconnect and try again.'}
let section='',tab='mine',query='',offset=0,epoch=0,session,admin=false;
let coach,closing,check;
const modal=add(document.body,'dialog','','dialog140');
modal.setAttribute('aria-label','Academy coach');
function dismiss(){
  clearInterval(check);closing?.();closing=null;coach=null;
  if(modal.open)modal.close();modal.replaceChildren();
}
modal.onclose=()=>{if(!modal.open)dismiss()};
modal.oncancel=e=>{e.preventDefault();dismiss()};
function locked(){return !!window.inMatch || !!document.hidden}
async function permitStudy(){
  if(locked())return false;
  try{return !(member&&(await cloud.info()).active)&&!locked()}catch{return false}
}
async function explorePosition(p){
  if(locked()||modal.open||p.practicing)return;
  modal.setAttribute('aria-label','Position explorer');
  const h=row(modal);add(h,'strong','Position explorer');button(h,'Close',dismiss);
  const body=add(modal,'div','Checking position…');modal.showModal();coach=body;
  const allowed=async()=>coach===body&&await permitStudy()&&coach===body;
  if(!await allowed()){if(coach===body)body.textContent='Finish online games and reconnect to use the position explorer.';return}
  try{
    const [{mountModern,mountEndgame},{mountPersonal}]=await Promise.all([import('./archive142.js?v=165'),import('./my-positions143.js')]);
    if(!await allowed())return;
    body.replaceChildren();
    const clean=[mountEndgame(body,{fen:p.fen,allowed})];
    if(member)clean.push(mountPersonal(body,{fen:p.fen,allowed,review:(pgn,side,id)=>{dismiss();window.academyReview(pgn,side,id)}}));
    closing=()=>clean.forEach(fn=>fn());
    mountModern(body,{initialFen:p.fen,allowed,
      view:(doc,practice,path)=>{dismiss();view(doc,practice,path)},
      create:(doc,path)=>{dismiss();create(doc,path)}});
    check=setInterval(async()=>{if(!await allowed()&&coach===body)dismiss()},15000);
  }catch(e){if(coach===body)body.textContent=report(e)}
}
async function analyzePosition(p){
  if(locked()||modal.open||p.practicing)return;
  modal.setAttribute('aria-label','Position analysis');
  const h=row(modal);add(h,'strong','Position analysis');button(h,'Close',dismiss);
  const body=add(modal,'div','Checking position…');modal.showModal();coach=body;
  const allowed=async()=>coach===body&&await permitStudy()&&coach===body;
  if(!await allowed()){if(coach===body)body.textContent='Finish online games and reconnect to use position analysis.';return}
  try{
    const {mountAnalysis}=await import('./analysis144.js');
    if(!await allowed()){if(coach===body)body.textContent='Position analysis unavailable during an online game.';return}
    body.replaceChildren();
    closing=mountAnalysis(body,{fen:p.fen,title:p.chapter||p.title,allowed,
      contribute:member?data=>logEvaluation(data,async()=>{
        const token=await access();
        return profile===window.academyLocalProfile&&!locked()?token:null;
      }):undefined,
      onSave:({fen,line,title,note})=>{
        const c=chapter(title,fen,line);(c.root.kids[0]||c.root).note=note;dismiss();
        if(session&&!session.readonly){
          const s=session;s.doc.chapters.push(c);s.changed();s.render({index:s.doc.chapters.length-1,history:[]});
        }else create({title,folder:'Engine lines',chapters:[c]});
      },
      onCoach:ctx=>{dismiss();ask(ctx)},
      onAnalyze:ctx=>{dismiss();analyzePosition({fen:ctx.fen,title:ctx.title})}});
    check=setInterval(async()=>{if(!await allowed()&&coach===body)dismiss()},10000);
  }catch(e){if(coach===body)body.textContent=report(e)}
}
async function decisionLab(){
  if(locked()||modal.open)return;
  modal.setAttribute('aria-label','Decision Lab');
  const h=row(modal);add(h,'strong','Decision Lab');button(h,'Close',dismiss);
  const body=add(modal,'div','Checking training access…');modal.showModal();coach=body;
  const allowed=async()=>coach===body&&await permitStudy()&&coach===body;
  if(!await allowed()){if(coach===body)body.textContent='Finish online games and reconnect to use Decision Lab.';return}
  try{
    const {mountDecisionLab}=await import('./decision194.js');
    if(!await allowed()){if(coach===body)body.textContent='Decision Lab unavailable during an online game.';return}
    body.replaceChildren();
    closing=mountDecisionLab(body,{allowed,read:()=>decisionResults194(),write:next=>decisionResults194(next),blocked:dismiss});
    check=setInterval(async()=>{if(!await allowed()&&coach===body)dismiss()},10000);
  }catch(e){if(coach===body)body.textContent=report(e)}
}
async function ask(ctx){
  if(locked()||modal.open)return;
  modal.setAttribute('aria-label','Academy coach');
  const h=row(modal);add(h,'strong','My coach');button(h,'Close',dismiss);
  const body=add(modal,'div','Checking position…');
  modal.showModal();
  coach=body;
  let deadline=0;
  async function permit(){
    if(body!==coach)return false;
    try{
      if(locked() || (member && (await cloud.info()).active))throw Error('Finish your online games to use the coach.');
      if(body!==coach||locked())return false;
      deadline=Date.now()+25000;return true;
    }catch(e){
      if(body===coach){
        clearInterval(check);closing?.();closing=null;
        body.textContent=report(e);
      }
      return false;
    }
  }
  if(!await permit())return;
  try{
    const {mountCoach}=await import('./coach140.js?v=195');
    if(body!==coach||locked())return;
    check=setInterval(permit,15000);
    body.replaceChildren();
    closing=mountCoach(body,{...ctx,allowed:()=>coach===body&&!locked()&&Date.now()<deadline,
      rating:get('rating',800),
      onMistakes:()=>{dismiss();listed('practice')},
      onOpeningPosition:ctx=>{dismiss();analyzePosition(ctx)},
      onOpeningSpar:async ctx=>{
        const trigger=document.activeElement;
        async function launch(replace){
          if(coach!==body||body.hidden)return;
          if(!await permitStudy()||coach!==body){if(coach===body)dismiss();return}
          if(body.hidden)return;
          const result=window.practiceFen?.(ctx.fen,{adaptive:true,side:ctx.side,replace});
          if(result===true){dismiss();return}
          if(!result?.confirmFen)return;
          body.hidden=true;
          const prompt=add(modal,'div');
          add(prompt,'p','Replace your unfinished practice game with opening practice after '+ctx.san+'?');
          const actions=row(prompt);
          function restore(){prompt.remove();body.hidden=false;trigger?.focus()}
          const keep=button(actions,'Keep game',restore);
          button(actions,'Replace game',()=>{restore();return launch(result.confirmFen)});
          keep.focus();
        }
        await launch();
      },
      onPractice:(id,recall=false)=>{
        dismiss();
        if(id){startLesson(id,train,{recall});return}
        if(section!=='coach')page('coach');
        const plan=el('weekly142');plan.querySelector('details').open=true;
        plan.scrollIntoView({block:'start'});
      },
      onStudy:({fen,line,title,note})=>{
        const c=chapter(title,fen,line);
        (c.root.kids[0]||c.root).note=note;dismiss();
        if(session&&!session.readonly){
          session.doc.chapters.push(c);session.changed();session.render();
        }else create({title,folder:'Coach lines',chapters:[c]});
      }});
  }catch(e){if(body===coach)body.textContent=report(e)}
}
function stop(){
  epoch++;dismiss();
  if(session){
    const prev=session;session=null;prev.stop?.();prev.editor?.destroy();
    clearTimeout(prev.timer);
    if(prev.dirty&&!prev.busy&&!prev.conflict&&!window.inMatch)prev.flush();
  }
  edit.hidden=true;edit.replaceChildren();
}
function showStudy(){
  if(window.inMatch)return false;
  if(section!=='study')page('study');
  return section==='study';
}
function create(doc,initialPath){
  if(showStudy())open({doc,role:'owner',revision:0,status:'private',members:[]},{fresh:true,initialPath});
}
function view(doc,practice=false,initialPath){
  if(showStudy())open({doc,role:'viewer',revision:0,status:'example'},{practice,initialPath});
}
function train(doc,onAnswer,returnTo=doc.folder==='Academy lessons'?'paths':''){
  if(showStudy())open({doc,role:'viewer',revision:0,status:'example'},{practice:true,quizOnly:true,onAnswer,returnTo});
}
const learn=learning({member,el,storage,cloud,add,row,button,listed,train,personalCards});
function listed(scope){
  if(!showStudy())return;
  if(tab!==scope){query='';offset=0}
  tab=scope;library();
}
function copy(doc){
  const fresh=structuredClone(doc);
  fresh.title=('Copy of '+doc.title).slice(0,120);create(fresh);
}
function drafts(p){
  const keys=[];
  try{for(let i=0;i<localStorage.length;i++){
    const key=localStorage.key(i);if(key?.startsWith(prefix))keys.push(key);
  }}catch{}
  for(const k of keys){
    const saved=storage(k);if(!saved?.doc?.chapters)continue;
    const line=row(p);
    button(line,saved.doc.title+' · On this device',()=>open({...saved,role:saved.role||'owner',members:[]},{draft:k}));
    button(line,'Discard draft',()=>{
      if(confirm('Remove only this local draft?')){erase(k);line.remove()}
    });
  }
}
function showChange(s,msg){
  s.conflict=true;clearTimeout(s.timer);
  s.note.textContent=msg;
  s.recover.replaceChildren();
  if(s.dirty)button(s.recover,'Keep as a private copy',()=>{
    erase(s.key);s.dirty=false;copy(s.doc);
  });
  if(s.id)button(s.recover,'Open latest',async()=>{
    if(s.dirty&&!confirm('Replace local edits with the cloud version?'))return;
    try{
      const fresh=await cloud.get(s.id);if(session!==s)return;
      erase(s.key);s.dirty=false;open(fresh);
    }catch(e){s.note.textContent=report(e)}
  });
}
async function open(record,{fresh=false,draft='',practice=false,quizOnly=false,onAnswer,returnTo='',initialPath}={}){
  stop();const run=epoch;
  hub.hidden=classic.hidden=true;edit.hidden=false;
  const back=()=>{
    if(returnTo){
      page(returnTo);
      el(returnTo==='paths'?'curriculum142':'weekly142')?.scrollIntoView({block:'start'});
    }else{listed(tab);window.scrollTo(0,0)}
  };
  const bar=row(edit);
  const leave=button(bar,returnTo==='paths'?'‹ Lessons':returnTo==='coach'?'‹ Weekly coaching':'‹ Study',back);
  const doc=record.doc;
  const s=session={doc,id:record.id,revision:record.revision||0,record,
    readonly:record.role==='viewer',key:draft||prefix+crypto.randomUUID(),dirty:false,busy:false,version:0};
  const title=field(bar,'Study title',doc.title),folder=field(bar,'Folder',doc.folder||'',80);
  title.readOnly=folder.readOnly=s.readonly;
  title.className='title140';folder.className='folder140';
  const checkOnly=quizOnly&&doc.folder==='Weekly coaching';
  if(s.readonly&&!checkOnly)button(bar,'Make a copy',()=>copy(doc));
  if(!s.readonly&&doc.folder!=='Repertoire'){
    const mark=button(bar,'Use as repertoire',()=>{
      folder.value='Repertoire';folder.dispatchEvent(new Event('input'));mark.remove();
    });
  }
  const save=button(bar,'Sync now',()=>s.flush());save.hidden=!member||s.readonly;
  const more=add(edit,'details','','share140');
  const summary=add(more,'summary','Sharing');
  const panel=add(more,'div');
  s.note=status(edit);s.recover=row(edit);
  const social=add(edit,'div');
  const host=add(edit,'div');
  const message=()=>s.id?'Synced · '+s.record.owner+' · '+s.record.role+' · '+s.record.status:
    s.readonly?'Practice here or make your own editable copy.':'New private study';
  s.note.textContent=message();
  const local=()=>{
    try{
      localStorage.setItem(s.key,JSON.stringify({id:s.id,revision:s.revision,doc:s.doc,status:s.record.status,role:s.record.role}));
      return true;
    }catch{return false}
  };
  s.changed=()=>{
    if(s.readonly||session!==s)return;
    s.dirty=true;s.version++;
    const stored=local();
    if(s.conflict){showChange(s,'Keep a private copy before opening the latest revision.');return}
    s.note.textContent=stored?(member?'Saving…':'Saved on this device'):'Local storage full. Export PGN to keep a copy.';
    clearTimeout(s.timer);
    if(member&&!s.conflict)s.timer=setTimeout(s.flush,s.stop?600:1400);
  };
  function watch(){
    if(!s.id||session!==s||s.stop||(!s.record.members?.length&&s.record.role==='owner'&&s.record.status==='private'))return;
    s.stop=watchStudy(social,s,newer=>{
      if(session!==s)return;
      if(s.dirty||s.editor?.position()?.practicing||(edit.contains(document.activeElement)&&document.activeElement.matches('input,textarea,select'))||modal.open)
        return showChange(s,'This study changed. Open the latest version when ready.');
      open(newer);
    },e=>{
      if(session!==s)return;
      if(e.code==='auth'||e.code==='access'||e.code==='active'){
        s.stop();dismiss();s.editor?.destroy();s.conflict=true;
        host.replaceChildren();bar.replaceChildren(leave);more.remove();s.recover.replaceChildren();
        if(!s.dirty){doc.title='';doc.folder='';doc.chapters=[]}
      }
      s.note.textContent=report(e);
    });
  }
  s.flush=async()=>{
    if(!member||s.readonly||!s.dirty||s.busy||s.conflict||window.inMatch)return;
    clearTimeout(s.timer);
    const n=s.version;s.busy=true;save.disabled=true;
    try{
      const updated=await cloud.save(s.id||null,s.revision,structuredClone(doc));
      s.record=updated;s.id=updated.id;s.revision=updated.revision;
      if(n===s.version){erase(s.key);s.dirty=false;s.note.textContent=message()}
      else {local();s.timer=setTimeout(s.flush,s.stop?600:1400)}
      if(session===s){watch();sharing()}
      else if(section==='study'&&!session&&tab==='mine')library();
    }catch(e){
      if(['conflict','access'].includes(e.code))showChange(s,report(e));
      else s.note.textContent=report(e)+' Changes have not synced.';
    }finally{s.busy=false;save.disabled=false}
  };
  title.oninput=()=>{doc.title=title.value.trim()||'Untitled study';s.changed()};
  folder.oninput=()=>{doc.folder=folder.value.trim();s.changed()};
  async function access(role,name=''){
    if(session!==s||s.busy||s.dirty||s.conflict){
      s.note.textContent='Wait for your edits to sync before changing access.';return;
    }
    s.busy=true;panel.inert=true;
    try{
      if(role==='delete'){
        if(!confirm('Delete this cloud study for everyone?'))return;
        await cloud.remove(s.id,s.revision);if(session===s)back();return;
      }
      const result=await cloud.share(s.id,s.revision,name,role);
      if(session!==s)return;
      s.record=result;s.revision=result.revision;
      s.note.textContent=message();sharing();watch();
    }catch(e){
      if(e.code==='conflict')showChange(s,report(e));
      else s.note.textContent=report(e);
    }finally{s.busy=false;panel.inert=false;if(s.dirty&&!s.conflict)s.flush()}
  }
  function sharing(){
    s.social?.();panel.replaceChildren();
    const r=s.record,owner=r.role==='owner';
    more.hidden=!s.id||(!owner&&!r.admin);
    if(more.hidden)return;
    summary.textContent=(owner?'Sharing & settings':'Moderation')+' · '+r.status;
    if(owner){
      add(panel,'p','Invited players see this study in Shared. Editors can change every chapter. Keep personal details out of shared notes.');
      const line=row(panel),name=field(line,'Academy username','',48),select=add(line,'select');
      select.setAttribute('aria-label','Permission');
      select.add(new Option('Viewer','viewer'));select.add(new Option('Editor','editor'));
      button(line,'Invite',()=>{if(name.value.trim())access(select.value,name.value.trim())});
      for(const m of r.members||[]){
        const group=row(panel);add(group,'span',m.name+' · '+m.role);
        button(group,'Remove',()=>access('remove',m.name));
      }
      const pub=row(panel);
      if(['pending','published'].includes(r.status))
        button(pub,'Withdraw from Explore',()=>access('private'));
      else button(pub,'Submit to Explore',()=>{
        if(confirm('Submit all chapters, notes and your username for public discovery after admin approval?'))access('public');
      });
      button(pub,'Delete study',()=>access('delete'));
    }
    if(r.admin&&['pending','published'].includes(r.status)){
      const adminRow=row(panel);
      if(r.status==='pending')button(adminRow,'Approve',()=>access('approve'));
      button(adminRow,'Decline or unpublish',()=>access('decline'));
    }
  }
  sharing();
  try{
    const {mountStudio}=await import('./studio140.js?v=185');
    if(run!==epoch)return;
    s.refresh=()=>{title.value=doc.title;folder.value=doc.folder||'';sharing();s.note.textContent=message()};
    s.render=initialPath=>{
      s.editor?.destroy();
      s.editor=mountStudio(host,doc,{readonly:s.readonly,change:s.changed,
        initialPath,position:p=>s.broadcast?.(p),quizOnly,onAnswer,exitCheck:checkOnly?back:null,
        practiceKey:quizOnly?null:profile+':'+(s.id||doc.title),practice,promptOnly:quizOnly||['From my games','Master games','Academy studies'].includes(doc.folder),
        analyze:analyzePosition,
        explore:explorePosition,
        ask:p=>ask({fen:p.previousFen||p.fen,played:p.san||undefined,title:p.chapter})});
    };
    s.render(initialPath);watch();
    if(fresh||draft)s.changed();
    window.scrollTo(0,0);
  }catch(e){s.note.textContent='Could not open this study. '+report(e)}
}

function preview(parent,fen){
  const diagram=add(parent,'div','','preview140');
  diagram.setAttribute('aria-hidden','true');
  const game=new Chess(fen),pieces=game.board().flat();
  if(game.turn()==='b')pieces.reverse();
  for(const [i,piece] of pieces.entries()){
    const square=add(diagram,'span','','square140');
    if((Math.floor(i/8)+i)%2)square.classList.add('dark140');
    if(piece)square.append(window.academyPiece('kqrbnp'.indexOf(piece.type)+(piece.color==='b'?6:0)));
  }
  return diagram;
}
function tile(parent,title,detail,action,label='Open'){
  const card=add(parent,'article','','tile140');
  add(card,'strong',title);add(card,'small',detail);
  const buttons=row(card);button(buttons,label,action);
  return buttons;
}
function personal(parent){
  learn.practice(parent);
  const list=collections(personalCards());
  add(parent,'p',list.length?'Your recent reviews, organized by mistake. Practice the critical positions or make an editable copy.':'Review a completed game and choose your side. Missed moves will appear here automatically.');
  const grid=add(parent,'div','','grid140');
  for(const doc of list){
    const count=doc.chapters.length;
    const line=tile(grid,doc.title,count+' position'+(count===1?'':'s'),()=>view(doc,true),'Practice');
    button(line,'Study',()=>view(doc));
  }
  if(!list.length)button(parent,'Review a game',()=>page('gameReview'),'primary');
}
function templateList(parent){
  const grid=add(parent,'div','','grid140');
  if(tab==='masters'){
    const modern=add(parent,'div');grid.before(modern);
    const search=()=>import('./archive142.js?v=165').then(({mountModern})=>{
      if(modern.isConnected){modern.replaceChildren();mountModern(modern,{view,create,allowed:permitStudy})}
    }).catch(()=>{modern.textContent='Modern games unavailable. ';button(modern,'Retry',search)});
    search();
    for(const b of books){
      const act=()=>view(classicBook(b));
      const line=tile(grid,b.title,b.players+' · '+b.event,act);
      button(line,'Predict moves',()=>view(classicBook(b),true));
      const g=new Chess();
      for(const m of b.line.split(' ').slice(0,b.chapters[0][0]))g.move(m);
      line.parentElement.prepend(preview(line.parentElement,g.fen()));
    }
    const shelf=add(parent,'div','Loading championship archive…');
    const load=()=>import('./masters141.js?v=142').then(({mountMasters})=>{
      if(!shelf.isConnected)return;
      shelf.replaceChildren();mountMasters(shelf,{view,create});
    }).catch(()=>{shelf.textContent='Archive unavailable. ';button(shelf,'Retry',load)});
    load();
  }else{
    grid.before(Object.assign(document.createElement('p'),{textContent:'Choose a starting move or put your own study in the Repertoire folder. Game Review will check your saved lines automatically.'}));
    const groups=new Map();
    for(const l of lessons){
      const key=l.line[0];
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(l);
    }
    for(const [move,lines] of groups){
      const title='1. '+move.slice(2)+' repertoire';
      const btn=tile(grid,title,lines.length+' opening lines · '+lines.slice(0,2).map(l=>l.name).join(', '),()=>view(repertoire(lines,title)),'Explore');
      button(btn,'Build my own',()=>create(repertoire(lines,title)));
    }
    button(parent,'All opening drills',()=>page('library'));
  }
}
function library(){
  stop();const run=epoch;
  hub.hidden=false;classic.hidden=tab!=='classic';hub.replaceChildren();
  const header=row(hub);header.classList.add('head140');
  add(header,'h2','Study');
  button(header,'My coach',()=>page('coach'));
  button(header,'+ New study',()=>composer(),'primary');
  const tabs=row(hub);tabs.classList.add('tabs140');
  function route(id,label){
    const n=button(tabs,label,()=>listed(id));
    n.setAttribute('aria-pressed',String(tab===id));
  }
  for(const [id,label] of [['mine','My studies'],['academy','Academy'],['practice','From my games'],['openings','Repertoire'],['masters','Master games'],['shared','Shared'],['public','Explore'],['classic','Classic library']])route(id,label);
  if(admin)route('pending','Moderation');
  else if(member)cloud.info().then(r=>{
    if(r.admin&&epoch===run){admin=true;route('pending','Moderation')}
  }).catch(()=>{});
  const body=add(hub,'div');
  if(tab==='classic')return;
  if(tab==='academy')return mountAcademyStudies(body,{view,create,train});
  if(tab==='practice')return personal(body);
  if(tab==='masters'||tab==='openings')return templateList(body);
  if(tab==='mine'){
    drafts(body);
    const hero=add(body,'div','','hero140');
    const text=add(hero,'div','','intro140');
    const cards=personalCards();
    const game=new Chess(),master=books[0];
    const [ply,,prompt]=master.chapters[0];
    for(const m of master.line.split(' ').slice(0,ply))game.move(m);
    const first=collections(cards.slice(0,1))[0];
    const fen=first?.chapters[0].fen||game.fen();
    add(text,'small',first?'FROM YOUR REVIEWS':'PAUL MORPHY · PARIS, 1858','tag140');
    add(text,'strong',first?'Revisit a missed move':'Can you find Morphy’s move?');
    add(text,'p',first?first.chapters[0].root.question:prompt);
    button(text,first?'Try again':'Predict the move',()=>view(first||classicBook(master),true),'primary');
    hero.prepend(preview(hero,fen));
  }
  if(!member){
    add(body,'p','Guest studies stay on this device. Sign in to sync or share a study.');
    button(body,'Sign in',()=>window.openAccess90?.(false,'study'));return;
  }
  if(tab==='public')showTrends(body,id=>cloud.get(id).then(r=>{if(epoch===run)open(r)}));
  if(tab==='pending')moderateReviews(body);
  const search=add(body,'form','','row140');
  const term=field(search,'Search title, folder or player',query);term.type='search';
  add(search,'button','Search').type='submit';
  search.onsubmit=e=>{e.preventDefault();query=term.value.trim();offset=0;library()};
  if(query)button(search,'Clear',()=>{query='';offset=0;library()});
  const note=status(body);note.textContent='Loading studies…';
  const grid=add(body,'div','','grid140');
  if(tab==='public')mountAcademyStudies(body,{view,create,train,compact:true,browse:()=>listed('academy')});
  cloud.list(tab,query,offset).then(rows=>{
    if(epoch!==run)return;
    note.textContent=rows.length?'':query?'No matching studies.':tab==='mine'?
      'Your new studies will be saved privately. Older notebooks are in Classic library.':
      tab==='shared'?'Studies shared with your Academy username will appear here.':'No studies available yet.';
    for(const item of rows){
      const openRow=async practice=>{
        try{
          const r=await cloud.get(item.id);
          if(epoch===run)open(r,{practice});
        }catch(e){note.textContent=report(e)}
      };
      const line=tile(grid,item.title,[item.folder,item.owner,item.status,item.role].filter(Boolean).join(' · '),()=>openRow(false));
      button(line,'Practice',()=>openRow(true));
    }
    if(offset)button(body,'Previous',()=>{offset-=30;library()});
    if(rows.length===30)button(body,'Next',()=>{offset+=30;library()});
  }).catch(e=>{note.textContent=report(e);button(body,'Retry',library)});
}
function composer(){
  const prev=el('new140');if(prev){prev.querySelector('input').focus();return}
  const form=document.createElement('form');form.id='new140';form.className='panel';
  hub.firstChild.after(form);
  const line=row(form),name=field(line,'Study name'),folder=field(line,'Folder (optional)','',80);
  name.required=true;
  const text=add(form,'textarea');text.rows=3;text.placeholder='Optional PGN with variations, or a FEN position';
  text.setAttribute('aria-label','Starting PGN or FEN');
  const actions=row(form);
  add(actions,'button','Create study','primary').type='submit';
  button(actions,'Cancel',()=>form.remove());
  const note=status(form);
  form.onsubmit=e=>{
    e.preventDefault();
    try{
      if(!name.value.trim())throw Error('Enter a study name.');
      const raw=text.value.trim();
      const chapters=raw?(/^[prnbqkPRNBQK1-8]+\//.test(raw)?[chapter('Position',raw)]:parsePGN(raw)):[chapter('Chapter 1')];
      create({title:name.value.trim(),folder:folder.value.trim(),chapters});
    }catch(e){note.textContent=report(e)}
  };
  name.focus();
}
window.addEventListener('copyStudy140',e=>create(classicBook(e.detail)));
window.reviewToStudio140=()=>{
  if(window.inMatch)return;
  try{
    const chapters=parsePGN(el('reviewPGN').value);
    create({title:chapters[0].title,folder:'Game reviews',chapters});
  }catch(e){el('reviewStatus').textContent=report(e)}
};
function reviewPosition(action){
  try{
    const p=JSON.parse(el('review140').dataset.position);
    if(p?.current&&p.fen)action(p);else throw Error();
  }catch{el('reviewStatus').textContent='Review a completed game and select a position first.'}
}
el('explain140').onclick=()=>reviewPosition(ask);
el('pin140').onclick=()=>reviewPosition(p=>create({title:'Position · '+p.title,folder:'Saved positions',chapters:[chapter(p.title,p.current)]}));
el('reviewAnalysis144').onclick=()=>reviewPosition(p=>analyzePosition({...p,fen:p.current}));
el('reviewExplorer144').onclick=()=>reviewPosition(p=>explorePosition({...p,fen:p.current}));
function courses(){
  learn.path();
  mountCurriculum(el('curriculum142'),{view,create,train});
}
function coachHome(){
  learn.report();
  mountAnalytics(el('analytics142'));
  mountWeekly(el('weekly142'),{train,day:today(),get,save:save142,button,add,row});
  const box=el('ask140');box.replaceChildren();
  const hero=add(box,'div','','hero140');
  const t=add(hero,'div');add(t,'strong','Ask about a move');
  add(t,'p',personalCards().length?'Compare your last missed move with Crownforge’s line, or try another reply.':'Try a practice position. After your first review, ask about your own moves.');
  const group=row(hero);button(group,'Ask coach',()=>ask(),'primary');
  button(group,'From my games',()=>listed('practice'));
  button(group,'Decision Lab',()=>decisionLab());
  mountLessonReview(box,{train});
}
window.addEventListener('visit',({detail})=>{
  section=detail;
  if(detail==='study'){if(!session)library();return}
  stop();
  if(detail==='coach')coachHome();
  if(detail==='paths')courses();
});
window.addEventListener('online',()=>session?.flush());
window.addEventListener('pagehide',()=>{dismiss();session?.flush()});
window.addEventListener('beforeunload',e=>{
  if(session?.dirty&&member){e.preventDefault();e.returnValue=''}
});
for(const event of ['liveStart','dailyMatchStarted125','identityChanged']){
  window.addEventListener(event,()=>{
    stop();if(section==='study'){hub.hidden=false;hub.replaceChildren();classic.hidden=true;add(hub,'p','Reopen Study after your game or account change.')}
  });
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)dismiss()});
if(!el('paths').classList.contains('hidden'))courses();
if(!el('study').classList.contains('hidden')){section='study';library()}
if(!el('coach').classList.contains('hidden')){section='coach';coachHome()}
