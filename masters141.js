import {Chess} from './assets/chess.mjs';
import {players,scores} from './master-scores141.js';

// One extra guided position in each featured game. Ply numbers are one-based.
// Keeping these tied to individual move scores also guards against an edition
// with a different move order in a later data update.
const guides=new Map([
  ['1972/6',[39,'e4','A new pawn center',
    'How did Fischer challenge the pawn on d5 without exchanging pieces?',
    'Fischer uses the e-pawn to challenge d5. When Spassky pushes past it, Fischer plays f4 and e5. Watch the two white pawns take space while the black pawn stays on d4.']],
  ['1985/16',[32,'Nd3','A knight behind enemy lines',
    'Where can Kasparov plant a knight that attacks b2 and f2 at once?',
    'The bishop on f5 protects d3. Both white pawns that might have chased the knight away have already left the c- and e-files. Follow the knight until move 34 and see how long it ties White down.']],
  ['1960/6',[42,'Nf4','Opening a path to the king',
    'Which knight move invites the g-pawn to leave the king and attacks the queen on e2?',
    'The knight attacks both the queen on e2 and the bishop on g2. After gxf4, Tal replies exf4. That pawn then drives down the board to f3 and captures the queen on e2.']],
  ['1921/10',[74,'hxg3','A fleeting pawn capture',
    'The g-pawn has just crossed two squares. What capture is available for this move only?',
    'Capablanca uses en passant. His pawn lands on g3 and removes the pawn on g4. After fxg3 the f2 square is empty and the black rook swings to a2.']],
  ['1935/26',[55,'e6','Two pawns side by side',
    'Which pawn push hits the knight on d7 and keeps the d-pawn in place?',
    'White’s pawn on d5 supports e6. From there the e-pawn attacks the knight on d7. The knight stays there until Euwe takes it on move 33.']],
  ['2008/5',[60,'Nf6','A counterattack on the queen',
    'The rook on d1 attacks Black’s queen. How did Anand attack White’s queen in return?',
    'The knight hits the queen on g4. If White takes on d4, the knight can take on g4. That is exactly what happened, leaving a dangerous black pawn on f4.']],
  ['1886/1',[32,'Nxe3+','Luring a pawn away',
    'Can you find a knight check that also attacks the queen on d1?',
    'The knight forks king and queen. White can remove it with fxe3, but that lets the bishop from c7 take on g3. Trace the diagonal from c7 through d6, e5 and f4.']],
  ['2000/2',[21,'Rxb7','The open b-file',
    'How did Kramnik use the file opened by his earlier b-pawn capture?',
    'The rook reaches the seventh rank before White castles. After Black takes the knight on f3, the reply gxf3 doubles White’s f-pawns. Look at what the active rook gets in return on e7.']],
  ['1927/1',[32,'Nxc2','Two targets at once',
    'Where can the black knight hit both the rook on e1 and the bishop on e3?',
    'The knight takes a pawn and forks two pieces. White can take it with the c1-rook, but the white knight on f4 is also under attack. Alekhine recovers the piece there with his queen.']]
]);

// Broad families only. ECO is from the historical record and may reflect
// transpositions reached many moves after the first move of a game.
function family(eco){
  const n=Number(eco.slice(1));
  switch(eco[0]){
    case 'A':return n<10?'Flank openings':n<40?'English':n<50?'Queen’s pawn':n<60?'Indian defenses':n<80?'Benoni':'Dutch';
    case 'B':return n<10?'King’s pawn':n<20?'Caro-Kann':'Sicilian';
    case 'C':return n<20?'French':n<50?'Open games':n<60?'Italian':'Ruy Lopez';
    case 'D':return n<10?'Queen’s pawn':n<20?'Slav':n<30?'Queen’s Gambit Accepted':n<70?'Queen’s Gambit Declined':'Grünfeld';
    case 'E':return n<10?'Catalan and Indian defenses':n<20?'Queen’s Indian and related':n<60?'Nimzo-Indian':'King’s Indian';
    default:return 'Unclassified';
  }
}
const fold=s=>s.normalize('NFD').replace(/[\u0300-\u036f'’]/g,'').toLowerCase();
export const masterGames=scores.map(([year,round,w,b,eco,result,line])=>{
  const white=players[w],black=players[b],opening=family(eco);
  const guide=guides.get(year+'/'+round);
  const title=white+' vs '+black+' · '+year+' · '+(round.endsWith('p')?'Playoff '+round.slice(0,-1):'Round '+round);
  return {title,year,round,white,black,eco,opening,result,line,guide,
    match:fold([title,opening,eco,guide?.[2]].join(' '))};
});

const names={k:'king',q:'queen',b:'bishop',r:'rook',n:'knight',p:'pawn'};
const value={k:100,q:9,r:5,b:3,n:3,p:1};
const resultText=r=>r===1?'White won.':r===-1?'Black won.':'Draw.';
const center=['d4','d5','e4','e5'];
const nameAt=p=>names[p.type]+' on '+p.square;

// These observations describe the played score. Geometry never establishes
// that a capture wins material, or that the historical move was optimal.
function observe(g,m,prev,legal,replies,player,ply,guide){
  const {from,to,piece,color,san,captured,promotion}=m;
  const who=names[piece],mover=player+'’s '+who;
  const marks=['G'+from+to];
  const point=(priority,theme,question,note,...targets)=>({priority,theme,question,note,
    marks:[...marks,...targets.map(t=>'R'+t)]});
  if(guide&&guide[0]===ply){
    if(guide[1]!==san)throw Error('Mismatched featured position');
    return point(100,'featured',guide[3],guide[4]);
  }
  if(g.inCheck()&&!replies.length)
    return point(20,'mate','Can you find the checkmate played by '+player+'?',
      'Checkmate. The king has no safe square and no legal capture or block can stop the check.');
  if(prev?.san.endsWith('+')&&legal.length===1&&!m.isEnPassant()&&!promotion)
    return point(16,'forced','Only one legal reply gets out of check. Can you find it?',
      player+(captured?' captures the '+names[captured]+' on '+to:piece==='k'?' brings the king to its only safe square on '+to:' blocks the check with the '+who+' on '+to)+'. Every other reply leaves the king in check.');
  if(promotion)
    return point(17,'promotion','Where did '+player+' promote, and which piece appeared?',
      'The pawn from '+from+' becomes a '+names[promotion]+' on '+to+'.'+(g.inCheck()?' The promotion also gives check.':''));
  if(m.isEnPassant())
    return point(15,'en passant','Which pawn can be captured en passant right now?',
      'The pawn on '+from+' lands on '+to+' and removes the pawn on '+prev.to+'. This capture is legal only on the immediate reply.');
  if(m.isKingsideCastle()||m.isQueensideCastle()){
    const short=m.isKingsideCastle(),rook=(short?'f':'d')+to[1];
    return point(5,'castling','Which way did '+player+' castle here?',
      'The king reaches '+to+' and the rook comes to '+rook+' in one move. Check whether a pawn still blocks the rook’s path up the '+rook[0]+'-file.');
  }
  const board=g.board().flat().filter(Boolean);
  const targets=board.filter(p=>p.color!==color&&p.type!=='k'&&p.type!=='p'&&g.attackers(p.square,color).includes(to))
    .sort((a,b)=>value[b.type]-value[a.type]);
  if(g.inCheck()){
    const checkers=g.attackers(board.find(p=>p.type==='k'&&p.color!==color).square,color);
    const reply=replies.length===1?' The only legal reply is '+replies[0]+'.':
      ' There are '+replies.length+' legal replies'+(replies.length<=3?' ('+replies.join(', ')+')':'')+'.';
    const threat=targets[0];
    if(threat)return point(13,'check and attack','How did '+player+' check and put pressure on the '+nameAt(threat)+'?',
      'The check comes from '+checkers.join(' and ')+'. From '+to+' the '+who+' also attacks the '+nameAt(threat)+'.'+reply,threat.square);
    return point(replies.length===1?11:7,'check','Which check did '+player+' play'+(replies.length===1?' to force a single legal reply':'')+'?',
      'The check comes from '+checkers.join(' and ')+'.'+reply);
  }
  if(targets.length>=2){
    const [a,b]=targets;
    return point(12,'double attack','How did '+player+' aim at both '+a.square+' and '+b.square+'?',
      'From '+to+' the '+who+' attacks the '+nameAt(a)+' and the '+nameAt(b)+'. Check which targets have defenders before counting on a material gain.',a.square,b.square);
  }
  if(piece==='p'&&(color==='w'?to[1]>='5':to[1]<='4')){
    const ahead=p=>color==='w'?p.square[1]>to[1]:p.square[1]<to[1];
    if(!board.some(p=>p.type==='p'&&p.color!==color&&ahead(p)&&Math.abs(p.square.charCodeAt(0)-to.charCodeAt(0))<=1)){
      const left=color==='w'?8-Number(to[1]):Number(to[1])-1;
      return point(10,'passed pawn','Which pawn did '+player+' move to put a passed pawn closer to promotion?',
        'The pawn on '+to+' has no enemy pawn ahead on its own or a neighboring file. It is '+left+(left===1?' rank':' ranks')+' from promotion. Which piece can block its path?');
    }
  }
  if(targets.length&&value[targets[0].type]>value[piece]){
    const t=targets[0];
    return point(8,'attack','How did '+player+' put pressure on the '+nameAt(t)+' with a less valuable piece?',
      mover+' now attacks the '+nameAt(t)+' from '+to+'. Before retreating, the opponent can look for a capture or a stronger threat.',t.square);
  }
  if(captured&&prev?.captured&&prev.to===to){
    const options=legal.filter(s=>s.includes('x'+to));
    return point(options.length>1?9:3,'recapture','How did '+player+' recapture on '+to+'?',
      player+' takes back with the '+who+' from '+from+'. '+(options.length>1?'Compare the resulting position with '+options.filter(s=>s!==san).join(' or ')+'.':'This was the only legal capture on '+to+'.'));
  }
  const covers=center.filter(s=>g.attackers(s,color).includes(to));
  if(covers.length&&['n','b','p'].includes(piece))
    return point(4,'center','Which '+who+' move did '+player+' play to cover '+covers.join(' and ')+'?',
      'From '+to+' the '+who+' covers '+covers.join(' and ')+'. Look for the opposing pieces that also control '+(covers.length===1?'this square.':'these squares.'),...covers);
  if(captured)return point(3,'capture','How did '+player+' capture the '+names[captured]+' on '+to+'?',
    mover+' takes the '+names[captured]+' on '+to+'. '+(replies.some(s=>s.includes('x'+to))?'The opponent can capture back on that square.':'There is no immediate legal recapture on that square.'));
  const guards=g.attackers(to,color);
  return point(1,'maneuver','Where did '+player+' move the '+who+' from '+from+'?',
    mover+' lands on '+to+'. '+(guards.length?'Friendly pieces cover this square from '+guards.join(', ')+'.':'No friendly piece covers that square. Check whether it can be attacked.'));
}

export function masterStudy(game){
  const {title,white,black,eco,opening,line,guide,result}=game;
  const g=new Chess();
  const chapter={title,fen:g.fen(),root:{kids:[]}};
  let node=chapter.root,prev,legal=g.moves().sort();
  const positions=[];
  for(let i=0;i<line.length;i++){
    const index=Array.isArray(line)?legal.indexOf(line[i]):line.charCodeAt(i)-33;
    if(!legal[index])throw Error('Invalid master game at ply '+(i+1));
    const m=g.move(legal[index]),replies=g.moves().sort();
    const clue=observe(g,m,prev,legal,replies,i%2?black:white,i+1,guide);
    const child={san:m.san,kids:[]};
    node.kids.push(child);
    if(i>=3)positions.push({...clue,i,node,child});
    node=child;prev=m;legal=replies;
  }
  // Spread prompts through the whole score and favor a mix of themes.
  const picks=[],themes=new Set();
  const count=Math.min(8,Math.max(3,Math.ceil(line.length/15)));
  const rank=p=>p.priority-(themes.has(p.theme)?6:0);
  const select=pool=>{
    const pick=pool.filter(p=>picks.every(q=>Math.abs(p.i-q.i)>=3))
      .sort((a,b)=>rank(b)-rank(a)||a.i-b.i)[0];
    if(!pick)return;
    picks.push(pick);themes.add(pick.theme);
    pick.node.question=pick.question;pick.child.note=pick.note;pick.child.marks=pick.marks;
  };
  if(guide)select(positions.filter(p=>p.theme==='featured'));
  for(let i=0;i<count;i++){
    const section=positions.filter(p=>Math.floor(p.i*count/line.length)===i);
    if(!picks.some(p=>section.includes(p)))select(section);
  }
  for(let i=picks.length;i<count;i++)select(positions);
  chapter.root.note=[guide?.[2],opening,eco,picks.length+' prediction stops'].filter(Boolean).join(' · ')+
    '. Replay the game or predict the moves actually played. Notes describe features of the position.';
  node.note=[node.note,resultText(result)].filter(Boolean).join(' ');
  return {title,folder:'Master games',chapters:[chapter]};
}

const defaults={q:'',player:'',opening:'',result:'',era:'',order:'featured',page:0};
const filters={...defaults}; // Retain the selection when returning from a replay.
const pageSize=9;
const featured=[...guides.keys()];
const oldFirst=(a,b)=>a.year-b.year||parseInt(a.round)-parseInt(b.round);
const sorters={
  oldest:oldFirst,
  newest:(a,b)=>b.year-a.year||oldFirst(a,b),
  shortest:(a,b)=>a.line.length-b.line.length,
  longest:(a,b)=>b.line.length-a.line.length,
  featured:(a,b)=>{
    const key=g=>g.guide?featured.indexOf(g.year+'/'+g.round):Infinity;
    return key(a)-key(b)||oldFirst(a,b);
  }
};
export function findMasters(criteria={}){
  const {q,player,opening,result,era,order}={...defaults,...criteria};
  const words=fold(q.trim()).split(/\s+/);
  return masterGames.filter(g=>
    (!player||g.white===player||g.black===player)&&
    (!opening||g.opening===opening)&&
    (!result||String(g.result)===result)&&
    (!era||era===(g.year<1948?'early':g.year<1970?'mid':g.year<1991?'late':'recent'))&&
    words.every(word=>g.match.includes(word))
  ).sort(sorters[order]||sorters.featured);
}

export function mountMasters(host,{view,create}){
  const add=(parent,tag,text='',cls='')=>{
    const n=document.createElement(tag);
    n.textContent=text;if(cls)n.className=cls;parent.append(n);return n;
  };
  const button=(parent,text,act,cls='')=>{
    const b=add(parent,'button',text,cls);b.type='button';b.onclick=act;return b;
  };
  const box=add(host,'section','','masters141');
  add(box,'h3','World championship archive');
  add(box,'p',masterGames.length+' annotated games · 1886–2008 · Free to replay, practice and copy.');
  const bar=add(box,'div','','row140 masters-filters');
  const search=add(bar,'input');
  search.type='search';search.placeholder='Player, year, opening or ECO';
  search.setAttribute('aria-label','Search championship games');
  search.value=filters.q;search.maxLength=100;
  search.oninput=()=>{filters.q=search.value;filters.page=0;render()};
  const fields={q:search};
  function select(key,label,options){
    const s=add(bar,'select');s.setAttribute('aria-label',label);
    for(const [value,name] of options)add(s,'option',name).value=value;
    s.value=filters[key];fields[key]=s;
    s.onchange=()=>{filters[key]=s.value;filters.page=0;render()};
  }
  select('player','Championship player',[['','All players'],...players.slice(1).sort().map(p=>[p,p])]);
  select('opening','Opening family',[['','All openings'],...[...new Set(masterGames.map(g=>g.opening))].sort().map(o=>[o,o])]);
  select('era','Championship era',[['','All eras'],['early','1886–1937'],['mid','1948–1969'],['late','1970–1990'],['recent','1991–2008']]);
  select('result','Game result',[['','All results'],['1','White wins'],['-1','Black wins'],['0','Draws']]);
  select('order','Order championship games',[['featured','Featured first'],['newest','Newest first'],['oldest','Oldest first'],['shortest','Shortest first'],['longest','Longest first']]);
  button(bar,'Reset filters',()=>{
    Object.assign(filters,defaults);
    for(const key in fields)fields[key].value=filters[key];
    render();
  });
  const pager=add(box,'div','','row140 masters-pager');
  const totals=add(pager,'small','','message140');totals.setAttribute('role','status');
  let matches=[];
  const surprise=button(pager,'Surprise me',()=>launch(matches[Math.floor(Math.random()*matches.length)],'replay'));
  const prev=button(pager,'Previous',()=>{filters.page--;render()});
  const next=button(pager,'Next',()=>{filters.page++;render()});
  const list=add(box,'div','','masters-list');
  const credits=add(box,'details','','share140');
  add(credits,'summary','How the notes and scores were made');
  add(credits,'p','Every game has automatic, rule-based notes on the actual board positions. Nine featured games include an extra written lesson. Predict the historical move even if another move also works. The score appears at the end of the replay.');
  const src=add(credits,'p','Scores adapted from Steven Jessup’s Chess Game Database (MIT), which credits mainali123/Chess-Dataset and PGN Mentor. The archive excludes the single-move forfeit record. ');
  const link=add(src,'a','Source and license');
  link.href='https://github.com/jessupthefish/chess-game-db';link.target='_blank';link.rel='noopener noreferrer';
  function launch(game,mode){
    if(!game)return;
    try{
      const doc=masterStudy(game);
      if(mode==='copy')create(doc);
      else view(doc,mode==='practice');
    }catch{totals.textContent='Could not open this game. Try reloading the archive.'}
  }
  function render(){
    matches=findMasters(filters);
    const start=filters.page*pageSize;
    const visible=matches.slice(start,start+pageSize);
    list.replaceChildren();
    totals.textContent=matches.length?(start+1)+'–'+(start+visible.length)+' of '+matches.length+' games':'No games found. Clear a filter or try a different name.';
    prev.disabled=start===0;next.disabled=start+pageSize>=matches.length;surprise.disabled=!matches.length;
    for(const game of visible){
      const card=add(list,'article','','master141');
      const copy=add(card,'div');
      if(game.guide)add(copy,'small',game.guide[2],'tag140');
      add(copy,'strong',game.title);
      add(copy,'small',[game.opening,game.eco,Math.ceil(game.line.length/2)+' moves'].filter(Boolean).join(' · '));
      const row=add(card,'div','','row140');
      for(const [mode,label] of [['replay','Replay'],['practice','Predict moves'],['copy','Make a copy']]){
        const btn=button(row,label,()=>launch(game,mode),mode==='replay'?'primary':'');
        btn.setAttribute('aria-label',label+' · '+game.title);
      }
    }
  }
  render();
  return box;
}
