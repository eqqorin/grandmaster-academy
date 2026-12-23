import {Chess} from './assets/chess.mjs';
import {chapter,append} from './studio-tree140.js';
import * as training from './training.js?v=123';
import {bank} from './curriculum-bank142.js';
import {openings} from './opening-guide142.js';

// The 18 topic sequences are ordered from single decisions to longer plans.
// Within a unit, 3 illustrated examples and 4 practice boards have distinct FENs.
const tracks={
  opening:['Opening plans','Connect development with a plan for the center. These are model lines and other moves can work.','Trace the pawn break','Compare the setups'],
  mateIn1:['Mate in one','Check every escape, capture and block before you play the final check.','Cover the exits','Find the finish',[
    'Queen geometry','Rook corridors','A knight through traffic','Bishop diagonals','The last pawn move','Capture the queen with mate']],
  mateIn2:['Mate in two','Picture the final check. Which square or defender must change first? Calculate one defensive reply before committing.','Set the trap','Close the net',[
    'The attacking queen','Lead with the rook','Change the diagonal','A knight opens the door','Pawn levers near the king','King moves in a mating net']],
  mateIn3:['Mate in three','Calculate three turns for your side. After each check look for an interposition, a capture or a flight square.','Organize the attack','Calculate to mate',[
    'A rook starts the hunt','Bishop-led attacks','Queen maneuvers','Lead with the knight','Break through with a pawn','The king joins the attack']],
  hangingPiece:['Loose pieces','Identify undefended targets. Check whether taking one allows a more valuable capture, a check or a mating threat.','Count defenders','Check the reply',[
    'The exposed knight','A bishop left behind','An unguarded rook','The vulnerable queen','An active king collects','Small pawn, big target']],
  fork:['Double attacks','Find two targets that one move can threaten. A check is especially useful because the king must be saved first.','Pair the targets','Cash in the fork',[
    'Knight forks','Pawn forks','Queen forks at range','A bishop starts the combination','Rook-led double attacks','Build a fork in stages']],
  pin:['Pins','Trace a line through a piece to the king or a more valuable target. Test whether the front piece can legally or profitably move.','Locate the line','Use the restriction',[
    'Bishop pressure','Rooks on open lines','The queen lines up','Pawn moves against a pin','Knights and pinned pieces','Convert a pin over several moves']],
  skewer:['Skewers','Look for two targets on one line. Attacking the front piece can force it aside and expose the second one.','Find the alignment','Reach the second target',[
    'Rook lines','Bishop lines','Queen lines','Set up with a knight','Set up with a pawn','Long skewer combinations']],
  discoveredAttack:['Discovered attacks','Look behind each movable piece. When it leaves a line, a rook, bishop or queen may suddenly attack a new target.','Unmask the line','Combine two threats',[
    'The knight steps aside','The bishop moves first','An opening pawn move','A rook changes the line','The queen moves first','A delayed discovery']],
  deflection:['Deflection','Identify a defender doing two jobs. Try to lure it away from a square it needs to protect.','Name the defender','Exploit the vacancy',[
    'Rook-led distractions','A knight diverts attention','Queen-led distractions','The bishop distracts','Use the pawn lever','Pull defenders away in sequence']],
  attraction:['Attraction','Picture a target on a worse square. Look for a check or offer that persuades it to go there.','Set the destination','Spring the second threat',[
    'Start with a rook','Start with a bishop','A pawn sets the bait','A queen sets the bait','Attraction in stages','A pawn capture to begin']],
  clearance:['Clearance','Find a piece that blocks a useful file, diagonal or landing square. Move it with purpose and see who can use the space.','Make room','Use the open line',[
    'Pawn clearance','Rook clearance','Queen clearance','Knight clearance','Bishop clearance','Delayed use of a square']],
  sacrifice:['Sacrifices','Calculate the strongest reply to a material offer. Keep going until you can see what the attacker gets in return.','Look past the cost','Prove the compensation',[
    'Bishop-led combinations','Knight-led combinations','Rook-led combinations','The queen leads the attack','The pawn moves first','Sustained compensation']],
  defensiveMove:['Active defense','Start with the opponent’s threat. Compare removing the attacker, stepping away, blocking and creating a stronger threat.','Read the danger','Find counterplay',[
    'The king steps out','Pawn defenses','Bishop defenses','Knight defenses','Rook defenses','Queen defenses']],
  quietMove:['Quiet moves','After considering checks and captures, search for a move that improves a piece or removes a resource. Recalculate after the best reply you can find.','Find the missing square','Maintain the threat',[
    'King maneuvers','Knight regrouping','Bishop repositioning','Pawn tempi','Rook maneuvers','The queen changes direction']],
  pawnEndgame:['Pawn endings','Count the moves to promotion. Include the opposing king, capture options and spare pawn moves before starting the race.','Count tempi','Win the race',[
    'Activate the king','Push at the right moment','Choose the pawn capture','Two precise decisions','Calculate a longer race','Deep pawn calculation']],
  rookEndgame:['Rook endings','Compare rook activity with pawn speed. Ask whether a check can buy time or force a king away from the promotion square.','Improve activity','Test the ending',[
    'Start with rook activity','Bring in the king','Choose a pawn advance','Trade or take a rook','A critical pawn capture','Long rook endings']],
  endgame:['Mixed endings','With fewer pieces each tempo matters. Compare king activity, loose material and the fastest route to promotion.','Evaluate the position','Choose a conversion',[
    'The bishop in an ending','The knight moves first','Start with a pawn','King activity','Rook activity','Queen activity']]
};
const names={k:'king',q:'queen',r:'rook',b:'bishop',n:'knight',p:'pawn'};
const side=c=>c==='w'?'White':'Black';
const other=c=>c==='w'?'b':'w';
const level=r=>r<1000?'Beginner':r<1500?'Intermediate':r<2100?'Advanced':'Master';
const levels=['Beginner','Intermediate','Advanced','Master'];
const openingRatings=[600,850,1100,1250,1500,1650,850,900,750,1350];
const cues={
  long:'Calculate at least four moves of your own.',longer:'Calculate at least five moves of your own.',
  short:'Find two precise moves of your own.'
};
function idea(tag){
  if(cues[tag])return cues[tag];
  if(tag[0]==='x')return 'Start by taking the '+names[tag[1]]+'.';
  return 'Examine moves by your '+names[tag]+' first.';
}
export const studyList=[],lessonList=[];
for(const [focus,[track,theme,a,b,topics]] of Object.entries(tracks)){
  for(let index=0;index<(focus==='opening'?openings.length:bank[focus].length);index++){
    const intro=focus==='opening'?openings[index]:null;
    const [tag,rows]=intro?['',intro[4]]:bank[focus][index];
    const id=focus+'-'+(index+1),title=intro?intro[0]:topics[index];
    const goal=intro?intro[1]:theme;
    const rating=intro?openingRatings[index]:rows[1][3];
    const base={focus,track,index,goal};
    studyList.push({...base,id,title,rating,level:level(rating)});
    for(let part=0;part<2;part++){
      const rating=intro?openingRatings[index]+part*150:Math.round((rows[3+part*2][3]+rows[4+part*2][3])/2);
      const task=intro?intro[2+part]:title+' · '+(part?b:a);
      const detail=intro?goal:part?'Use the idea in two harder positions. '+theme:idea(tag)+' '+theme;
      lessonList.push({...base,id:id+(part?'-b':'-a'),studyId:id,title:task,goal:detail,rating,level:level(rating),part});
    }
  }
}
const parts=Object.fromEntries([...studyList,...lessonList].map(t=>[t.id,t]));
function source(row,opening){
  if(!opening)return row;
  const [setup,play]=row,g=new Chess();
  for(const m of setup.split(' '))g.move(m);
  return ['',g.fen(),play];
}
const values={p:1,b:3,n:3,r:5,q:9,k:0};
const file=sq=>sq.charCodeAt(0)-97;
const rank=sq=>+sq[1]-1;
const square=(x,y)=>String.fromCharCode(97+x)+(y+1);
// Walk only a clear slider ray. Report a pin or skewer by showing both
// targets, and a discovery only when the vacated square was between them.
function lines(g,m,enemy){
  const result=[];
  for(const piece of g.board().flat()){
    if(piece?.color!==m.color||!'rbq'.includes(piece.type))continue;
    const from=piece.square;
    const dirs=[];
    if(piece.type!=='b')dirs.push([1,0],[-1,0],[0,1],[0,-1]);
    if(piece.type!=='r')dirs.push([1,1],[-1,-1],[1,-1],[-1,1]);
    for(const [dx,dy] of dirs){
      let opened=false,first;
      for(let x=file(from)+dx,y=rank(from)+dy;x>=0&&x<8&&y>=0&&y<8;x+=dx,y+=dy){
        const sq=square(x,y),target=g.get(sq);
        if(!target){if(sq===m.from)opened=true;continue}
        if(target.color!==enemy)break;
        const label=names[target.type]+' on '+sq;
        if(!first){
          if(opened&&from!==m.to&&target.type!=='p'){
            result.push({text:'Leaving '+m.from+' opens the '+names[piece.type]+' on '+from+' against the '+label+'.',marks:['B'+from+sq]});
            break;
          }
          if(from!==m.to)break;
          first={sq,label,type:target.type};continue;
        }
        if(target.type==='k'||first.type==='k'||values[target.type]>values[first.type]){
          const hint=target.type==='k'?' The front piece cannot leave this line.':'';
          result.push({text:'The '+first.label+' stands between the '+names[piece.type]+' and the '+label+'.'+hint,marks:['B'+first.sq+sq]});
        }
        break;
      }
    }
  }
  return result[0];
}
function describe(g,m,focus){
  const marks=['G'+m.from+m.to],parts=[],enemy=other(m.color);
  const name=names[m.piece];
  if(m.isKingsideCastle())parts.push('Short castling puts the king behind the pawns and brings the rook toward the center.');
  else if(m.captured)parts.push('The '+name+' takes the '+names[m.captured]+(m.isEnPassant()?' en passant':' on '+m.to)+'.');
  else parts.push('The '+name+' moves from '+m.from+' to '+m.to+'.');
  if(m.promotion)parts.push('The pawn becomes a '+names[m.promotion]+'.');
  const pieces=g.board().flat().filter(p=>p?.color===enemy);
  const king=pieces.find(p=>p.type==='k').square;
  if(g.inCheck()){
    const checkers=g.attackers(king,m.color);
    for(const sq of checkers)marks.push('R'+sq+king);
    if(g.isCheckmate()){
      const defenders=g.attackers(m.to,m.color);
      if(defenders.length&&checkers.includes(m.to))parts.push('The checking piece is covered from '+defenders.join(' and ')+'.');
      parts.push('The king on '+king+' has no legal escape. No capture or block can stop the check.');
    }else{
      const responses=g.moves();
      parts.push((checkers.length>1?'Double check. ':'Check. ')+(responses.length===1?'The only legal answer is '+responses[0]+'.':responses.length+' replies are legal. Check each escape and block.'));
    }
  }
  if(!g.isGameOver()){
    const ray=['skewer','pin','discoveredAttack','clearance'].includes(focus)&&lines(g,m,enemy);
    if(ray){parts.push(ray.text);marks.push(...ray.marks)}
    const targets=pieces.filter(p=>p.type!=='k'&&p.type!=='p'&&g.attackers(p.square,m.color).includes(m.to));
    if(targets.length){
      const key=targets.slice(0,2);
      for(const t of key)marks.push('Y'+m.to+t.square);
      if(!ray||key.length>1)parts.push('From '+m.to+' the '+names[m.promotion||m.piece]+' attacks the '+key.map(t=>names[t.type]+' on '+t.square).join(' and the ')+'.');
    }else if(!g.inCheck()&&m.piece==='p'&&!m.promotion&&(/endgame/i.test(focus)||(m.color==='w'?rank(m.to)>=5:rank(m.to)<=2))){
      const steps=m.color==='w'?8-Number(m.to[1]):Number(m.to[1])-1;
      parts.push('The pawn is '+steps+' rank'+(steps===1?'':'s')+' from promotion. Check for blockers and opposing pawns.');
    }else if(!g.inCheck()){
      const defended=g.attackers(m.to,m.color);
      if(defended.length)parts.push('Support comes from '+defended.slice(0,2).join(' and ')+'.');
    }
  }
  return {text:parts.join(' '),marks};
}
// Keep the source move first for "Show answer". Save every other legal
// immediate mate as a sibling so study practice and lesson grading agree.
function addMates(parent,move,focus){
  const position=new Chess(move.before);
  for(const san of position.moves()){
    if(!san.endsWith('#')||san===move.san)continue;
    const alternate=position.move(san);
    const {text,marks}=describe(position,alternate,focus);
    const child=append(parent,san);
    child.note=text;child.marks=marks;
    position.undo();
  }
  if(parent.kids.length>1)parent.question+=' Any checkmate counts.';
}
function build(item){
  if(!item)throw Error('Choose an Academy unit.');
  const {focus,index,track,goal,part}=item;
  const opening=focus==='opening';
  const [tag,positions]=opening?['',openings[index][4]]:bank[focus][index];
  const study=part==null,rows=study?positions.slice(0,3):positions.slice(3+2*part,5+2*part);
  const chapters=rows.map((row,i)=>{
    const [id,fen,solution]=source(row,opening);
    const g=new Chess(fen),moves=solution.split(' ');
    const guide=i===0,mode=study?['Pattern','Application','Challenge'][i]:guide?'Guided':'Independent';
    const c=chapter(mode+' · '+side(g.turn())+' · '+(opening?item.title:track+' · '+row[3]),fen);
    const plan=opening?goal:tracks[focus][1];
    const decisions=Math.ceil(moves.length/2);
    c.root.note=plan+(opening?'\nModel line after '+row[0]+'.':'\nLichess puzzle '+id+' · '+decisions+(decisions===1?' decision.':' decisions.'));
    let node=c.root,prior='',net=0;
    for(let ply=0;ply<moves.length;ply++){
      const m=g.move(moves[ply]);
      if(ply%2===0){
        if(!ply)node.question=opening?row[2]:plan+(guide?' '+idea(tag):'')+' Find the first move.';
        else node.question='After '+prior+', '+(ply===moves.length-1?'how do you finish this line?':'what is your continuation?');
      }
      const parent=node;
      node=append(parent,m.san);
      if(parent.question&&m.san.endsWith('#'))addMates(parent,m,focus);
      const {text,marks}=describe(g,m,focus);
      net+=(ply%2?-1:1)*((values[m.captured]||0)+(m.promotion?values[m.promotion]-1:0));
      const finish=ply===moves.length-1;
      node.note=finish&&opening?row[3]:text;
      if(!finish&&ply%2===0){
        const reply=new Chess(g.fen()).move(moves[ply+1]);
        if(!text.includes('only legal answer'))node.note+=' The model reply is '+reply.san+'.';
      }
      if(finish&&!opening&&!g.isCheckmate()){
        if(net>0)node.note+=' Over this line '+side(m.color)+' gains about '+net+' point'+(net===1?'':'s')+' of material. Check the next reply before counting the gain.';
        else if(net<0)node.note+=' '+side(m.color)+' has given up about '+(-net)+' point'+(net===-1?'':'s')+' of material in this line. Where is the compensation?';
        else node.note+=' The material balance is unchanged. Compare king safety and piece activity with the starting position.';
      }
      node.marks=marks;
      prior=m.san;
    }
    return c;
  });
  return {title:item.title,folder:study?'Academy studies':'Academy lessons',chapters};
}
export function studyDoc(id){return build(studyList.find(t=>t.id===id))}
export function lessonDoc(id){return build(lessonList.find(t=>t.id===id))}

const scope=()=> 'gm84:'+(globalThis.academyLocalProfile||'guest')+':curriculum142';
function progress(){
  try{return training.curriculumProgress142?.()??JSON.parse(localStorage.getItem(scope())||'{}')}catch{return {}}
}
const passed=(data,id)=>data[id]?.[4]===1;
// Spaced recall advances only when the learner passes an actual no-hint
// review on or after its due date, never by repeating a guided lesson.
export const reviewIntervals=[1,3,7,14,30,60];
function priorSchedule(last,today){
  if(!Array.isArray(last)||!Number.isInteger(last[0])||last[0]<0||
    !Number.isInteger(last[2])||!Number.isInteger(last[3])||last[3]<=0||last[2]<0||last[2]>last[3])return null;
  const attempted=Math.min(today,last[0]);
  if(last[2]!==last[3])return {stage:0,due:attempted,retry:true};
  const stage=last[6],due=last[7];
  if(last[0]<=today&&Number.isInteger(stage)&&stage>=0&&stage<reviewIntervals.length&&
    Number.isInteger(due)&&due>=0&&due<=attempted+reviewIntervals[stage])return {stage,due,retry:false};
  // Preserve the prior release's seven-day due date for existing clean records.
  return {stage:2,due:attempted+7,retry:false};
}
export function nextReviewSchedule(last,today,clear,recall){
  const old=priorSchedule(last,today);
  if(!clear)return {stage:0,due:today};
  if(!old||old.retry)return {stage:0,due:today+reviewIntervals[0]};
  if(recall&&old.due<=today){
    const stage=Math.min(reviewIntervals.length-1,old.stage+1);
    return {stage,due:today+reviewIntervals[stage]};
  }
  return {stage:old.stage,due:old.due};
}
function noteScore(id,correct,total,recall=false){
  const data=progress();
  const old=data[id],clear=correct===total;
  // Keep the most recent clean pass independent of the latest attempt so
  // practising again cannot undo a completed weekly coaching assignment.
  const day=Math.floor(Date.now()/86400000);
  const lastPass=clear?day:old?.[5]??(passed(data,id)&&old[2]===old[3]?old[0]:null);
  const schedule=nextReviewSchedule(old,day,clear,recall);
  const next={...data,[id]:[day,(old?.[1]||0)+1,correct,total,Number(clear||passed(data,id)),lastPass,schedule.stage,schedule.due]};
  try{
    if(training.curriculumProgress142)training.curriculumProgress142(next);
    else localStorage.setItem(scope(),JSON.stringify(next));
  }catch{return 'Practice complete. Progress could not be saved.'}
  return clear?'Lesson passed. '+correct+' of '+total+' correct on the first try. '+(schedule.due<=day?'No-hint recall is ready.':'Next recall in '+(schedule.due-day)+' day'+(schedule.due-day===1?'':'s')+'.'):
    correct+' of '+total+' first try. Try the lesson again for a clean pass.';
}
// Schedule recall from the actual latest result, not the permanent pass badge.
// Misses become ready immediately; successful spaced recall lengthens the interval.
// This uses the same compact, synced records as the existing lesson library.
export function lessonReviews(data=progress(),today=Math.floor(Date.now()/86400000)){
  const rows=[];
  for(const lesson of lessonList){
    const last=data?.[lesson.id],schedule=priorSchedule(last,today);
    if(!schedule)continue;
    const {due,retry}=schedule;
    rows.push({lesson,due,retry,ready:due<=today,correct:last[2],total:last[3]});
  }
  return rows.sort((a,b)=>Number(b.retry)-Number(a.retry)||a.due-b.due||a.lesson.rating-b.lesson.rating);
}
export function startLesson(id,train,{recall=false}={}){
  if(globalThis.inMatch)return;
  const profile=globalThis.academyLocalProfile;
  const doc=lessonDoc(id),queue=[];
  if(recall){
    for(const c of doc.chapters){
      // Withhold the initial motif and piece hints in recall mode; retain
      // played-move explanations and count every legal saved alternative.
      delete c.root.note;
      for(let node=c.root;node?.kids.length;node=node.kids[0]){
        if(node.question)node.question=node.kids[0].san.endsWith('#')?
          'Find checkmate. Any checkmate counts.':'Recall the continuation from this position.';
      }
    }
  }
  for(const [chapterIndex,c] of doc.chapters.entries()){
    const g=new Chess(c.fen);
    for(let n=c.root;n?.kids.length;n=n.kids[0]){
      if(n.question)queue.push({chapterIndex,fen:g.fen(),answers:n.kids.map(k=>k.san)});
      g.move(n.kids[0].san);
    }
  }
  let done=0,correct=0;
  return train(doc,a=>{
    if(globalThis.inMatch||profile!==globalThis.academyLocalProfile||done>=queue.length)return;
    const current=queue[done];
    if(a.chapterIndex!==current.chapterIndex||a.fen!==current.fen||!current.answers.includes(a.san))return;
    done++;if(a.success===true)correct++;
    if(done===queue.length)return noteScore(id,correct,done,recall);
  });
}
function preferences(focus){
  if(focus in tracks)return [focus];
  if(/opening|repertoire/i.test(focus))return ['opening'];
  if(/end|pawn|promotion/i.test(focus))return ['pawnEndgame','rookEndgame','endgame'];
  if(/mate|check|king/i.test(focus))return ['mateIn1','mateIn2','mateIn3'];
  if(/hang|safety|loose|capture|blunder/i.test(focus))return ['hangingPiece','defensiveMove'];
  if(/defen|protect/i.test(focus))return ['defensiveMove','quietMove'];
  if(/fork/i.test(focus))return ['fork'];
  if(/plan|strategy|position/i.test(focus))return ['quietMove','clearance'];
  return ['fork','pin','skewer','discoveredAttack','deflection','sacrifice'];
}
export function recommendLesson(focus='tactics',rating=800){
  const choices=preferences(String(focus)),data=progress();
  let rows=lessonList.filter(t=>choices.includes(t.focus));
  if(!rows.length)rows=lessonList;
  const remaining=rows.filter(t=>!passed(data,t.id));
  const pool=remaining.length?remaining:rows,base=Number(rating)||800;
  const cost=t=>Math.abs(t.rating-base)+(t.part&&!passed(data,t.studyId+'-a')?450:0)-
    (data[t.id]&&!passed(data,t.id)?250:0);
  return pool.slice().sort((a,b)=>cost(a)-cost(b))[0];
}

const states={study:{},lesson:{}};
const add=(p,tag,text='',cls='')=>{
  const x=document.createElement(tag);if(cls)x.className=cls;
  x.textContent=text;p.append(x);return x;
};
function button(p,text,fn,cls=''){
  const b=add(p,'button',text,cls);b.type='button';b.onclick=fn;return b;
}
function select(p,name,items,value,fn){
  const field=add(p,'select');field.setAttribute('aria-label',name);
  for(const [v,title] of items)field.add(new Option(title,v));
  field.value=value;field.onchange=()=>fn(field.value);return field;
}
function preview(p,item){
  const row=item.focus==='opening'?openings[item.index][4][0]:bank[item.focus][item.index][1][0];
  const g=new Chess(source(row,item.focus==='opening')[1]);
  const diagram=add(p,'div','','preview140');
  diagram.setAttribute('aria-hidden','true');
  const pieces=g.board().flat();
  if(g.turn()==='b')pieces.reverse();
  for(const [i,piece] of pieces.entries()){
    const dark=(Math.floor(i/8)+i)%2;
    const tile=add(diagram,'span','',dark?'square140 dark140':'square140');
    if(!piece)continue;
    const ix='kqrbnp'.indexOf(piece.type)+(piece.color==='b'?6:0);
    if(globalThis.academyPiece)tile.append(globalThis.academyPiece(ix));
    else tile.textContent='♔♕♖♗♘♙♚♛♜♝♞♟'[ix];
  }
}
export function mountLessonReview(parent,api){
  const today=Math.floor(Date.now()/86400000),reviews=lessonReviews(progress(),today);
  const due=reviews.filter(r=>r.ready);
  const box=add(parent,'section','','recall150');
  add(box,'h3','Lesson review');
  const status=add(box,'p',due.length?
    due.length+' lesson'+(due.length===1?' is':'s are')+' ready for recall.':
    reviews.length?'All caught up. Next review in '+(reviews[0].due-today)+' day'+(reviews[0].due-today===1?'':'s')+'.':
    'Complete a lesson to start your review schedule.');
  status.setAttribute('role','status');
  if(!reviews.length||!due.length)return box;
  add(box,'small','Recall the moves without the original prompts. Misses can be retried now. Successful scheduled recall increases the interval from one day to sixty days. Early replays do not postpone a review.');
  const list=add(box,'div','','recall150-list');
  for(const r of due.slice(0,3)){
    const row=add(list,'div','','row140 recall150-row');
    const detail=add(row,'div');
    add(detail,'strong',r.lesson.title);
    add(detail,'small',(r.retry?'Retry · Last run '+r.correct+'/'+r.total:
      r.due===today?'Due today':'Overdue by '+(today-r.due)+' days')+' · '+r.lesson.level);
    const b=button(row,'Review',()=>startLesson(r.lesson.id,api.train,{recall:true}),'primary');
    b.setAttribute('aria-label','Review '+r.lesson.title);
  }
  if(due.length>3)add(box,'small','Showing the first three. Complete one to bring the next into the queue.');
  return box;
}
function catalogue(parent,api,study){
  const items=study?studyList:lessonList,word=study?'studies':'lessons';
  const state=study?states.study:states.lesson;
  const data=progress();
  const box=add(parent,'div','',study?'academy142':'curriculum142');
  const header=add(box,'div','','head142');
  add(header,'h3',study?'Academy studies':'Lesson library');
  const passedCount=lessonList.filter(l=>passed(data,l.id)).length;
  add(header,'small',study?studyList.length+' guides · '+Object.keys(tracks).length+' topics':passedCount+' of '+items.length+' passed');
  if(study)add(box,'p','Three annotated positions in each guide. Explore the moves or try them on the board.');
  else{
    const meter=add(box,'progress');meter.max=items.length;meter.value=passedCount;
    meter.setAttribute('aria-label','Lesson library progress');
    add(box,'p','First solve a guided position, then apply the idea on a fresh board. A clean run through both earns a pass.');
    mountLessonReview(box,api);
  }
  const filters=add(box,'div','','row140 filters142');
  const change=(key,v)=>{state[key]=v;state.page=0;render()};
  const search=add(filters,'input');search.type='search';search.maxLength=90;search.placeholder='Find a topic or opening';
  search.setAttribute('aria-label','Search Academy '+word);
  search.value=state.query||'';search.oninput=()=>change('query',search.value);
  const topic=select(filters,'Filter '+word+' by topic',[['','All topics'],...Object.entries(tracks).map(([k,v])=>[k,v[0]])],state.topic||'',v=>change('topic',v));
  const difficulty=select(filters,'Filter '+word+' by level',[['','All levels'],...levels.map(l=>[l,l])],state.level||'',v=>change('level',v));
  const completion=study?null:select(filters,'Lesson status',[['','Any status'],['todo','To do'],['retry','Retry'],['passed','Passed']],state.status||'',v=>change('status',v));
  button(filters,'Clear filters',()=>{
    search.value=topic.value=difficulty.value='';if(completion)completion.value='';
    for(const k of Object.keys(state))delete state[k];render();
  });
  const nav=add(box,'div','','row140 pager142');
  const label=add(nav,'small');label.setAttribute('role','status');
  const prev=button(nav,'Previous',()=>{state.page--;render()});
  const next=button(nav,'Next',()=>{state.page++;render()});
  const grid=add(box,'div','','grid142');
  const details=add(box,'details');
  add(details,'summary','About these '+word);
  add(details,'p','Grandmaster Academy selected the examples, wrote the opening guides and built the annotated exercises. Board annotations for tactics and endings are generated from the played moves. The exercises follow one model line, and other moves can also work.');
  add(details,'p','Opening examples are original teaching lines. Puzzle positions and moves come from the public-domain Lichess puzzle collection, licensed under CC0.');
  const link=add(details,'a','Lichess puzzle database');link.href='https://database.lichess.org/#puzzles';link.target='_blank';link.rel='noopener noreferrer';
  function render(){
    const words=(state.query||'').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches=items.filter(t=>{
      if(state.topic&&state.topic!==t.focus||state.level&&state.level!==t.level)return false;
      if(state.status==='passed'&&!passed(data,t.id)||state.status==='todo'&&passed(data,t.id))return false;
      if(state.status==='retry'&&(!data[t.id]||passed(data,t.id)))return false;
      const text=[t.title,t.track,t.goal,t.focus,t.level,t.studyId&&parts[t.studyId]?.title].join(' ').toLowerCase();
      return words.every(w=>text.includes(w));
    });
    const size=6;state.page=Math.max(0,Math.min(state.page||0,Math.ceil(matches.length/size)-1));
    const offset=state.page*size;
    label.textContent=matches.length===1?(study?'1 study':'1 lesson'):matches.length?(offset+1)+'–'+Math.min(offset+size,matches.length)+' of '+matches.length+' '+word:'No matches. Try a different topic.';
    prev.disabled=!offset;next.disabled=offset+size>=matches.length;grid.replaceChildren();
    for(const t of matches.slice(offset,offset+size)){
      const card=add(grid,'article','','unit142');
      const line=add(card,'div','','lead142');
      if(study)preview(line,t);
      const text=add(line,'div');
      add(text,'small',t.level+' · '+t.track,'track142');
      add(text,'strong',t.title);
      if(!study){
        const last=data[t.id];
        add(text,'small',last?(passed(data,t.id)?'✓ Passed':'Retry')+' · Last run '+last[2]+'/'+last[3]:
          'Lesson '+(t.index*2+t.part+1)+' of '+(2*(t.focus==='opening'?openings.length:bank[t.focus].length))+' · '+(t.part?'Apply':'Learn'));
      }
      add(card,'p',t.goal);
      const actions=add(card,'div','','row140');
      if(study){
        button(actions,'Open guide',()=>api.view(studyDoc(t.id)),'primary');
        button(actions,'Quiz me',()=>api.train(studyDoc(t.id)));
      }else{
        button(actions,passed(data,t.id)?'Replay lesson':data[t.id]?'Retry lesson':'Start lesson',()=>startLesson(t.id,api.train),'primary');
        if(api.create)button(actions,'Save guide',()=>api.create(studyDoc(t.studyId)));
      }
    }
  }
  render();return box;
}
export function mountAcademyStudies(host,api){
  if(!api.compact)return catalogue(host,api,true);
  const box=add(host,'div','','compact142');
  add(box,'strong','Academy studies');
  const line=add(box,'div','','row140');
  add(line,'small','108 guides · Three annotated positions in each');
  if(api.browse)button(line,'Browse guides',api.browse);
  else{
    let shelf;
    const toggle=button(line,'Browse guides',()=>{
      if(!shelf)shelf=catalogue(box,api,true);
      else shelf.hidden=!shelf.hidden;
      toggle.textContent=shelf.hidden?'Browse guides':'Hide guides';
    });
  }
  return box;
}
export function mountCurriculum(host,api){
  host.replaceChildren();return catalogue(host,api,false);
}
