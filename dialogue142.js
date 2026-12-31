// Chess-specific dialogue. Remember references to legal moves on each board,
// never raw questions, names, engine scores, credentials or a chat transcript.
import {Chess} from './assets/chess.mjs';
import {strategyIntent} from './strategy141.js';

const names={p:'pawn',b:'bishop',n:'knight',r:'rook',q:'queen',k:'king'};
const color=c=>c==='w'?'White':'Black';
const other=c=>c==='w'?'b':'w';
const clean=s=>s.replace(/[+#]/g,'').replace(/0/g,'O');
const marker=/\b(?:[a-h][1-8]\s*(?:to|-|x)?\s*[a-h][1-8][qrbn]?|(?:[kqrbn][a-h1-8]?x?|[a-h]x)?[a-h][1-8](?:=?[qrbn])?|[o0]-[o0](?:-[o0])?)\b[+#]?/gi;
const token=/^[a-h][1-8][a-h][1-8][qrbn]?$/;
const simpler=/\b(simpler|more simply|simply|simple|rephrase|beginner|plain english|shorter|slow down|easier|in other words|eli5|explain like|confused|don.t (?:get|understand)|say that again|break (?:that|it) down)\b/i;
const counters=/\b(opponent|respond\w*|repl(?:y|ies)|defen[cs]e|refut\w*|punish\w*|counter\w*|tactical|tactics|danger|risks?|dangerous|they play|they take|they capture|takes? it|takes? back|stop it|fight back|answer that|what goes wrong)\b/i;
const compare=/\b(compa(?:re|ring|rison)|vs\.?|versus|prefer|difference|better|worse|or|rather than|instead of|stronger|weaker|choose between)\b/i;
const replyWords=/\b(?:after that|(?:they|he|she) (?:play|answer|go|respond|repl(?:y|ie)|take|push)(?:s|es)?|repl(?:y|ies)(?: with)?|responds? with|answers? with|opponent plays|opponent goes)\b/i;

export function dialogueMemory(profile,store){
  const key='gm84:'+profile+':dialogue142';
  let recent=[];
  if(profile&&profile!=='guest'){
    try{
      const old=JSON.parse(store?.getItem(key));
      if(Array.isArray(old))recent=old.filter(t=>t?.at>Date.now()-30*86400000&&typeof t.fen==='string'&&
        Array.isArray(t.moves)&&t.moves.length<=2&&t.moves.every(s=>typeof s==='string'&&token.test(s)))
        .slice(0,12).map(({fen,at,moves,pick})=>({fen,at,moves,pick:moves[pick]?pick:0}));
    }catch{}
  }
  function persist(){
    if(!profile||profile==='guest')return;
    try{
      const safe=recent.filter(t=>t.moves.length).map(({fen,at,moves,pick})=>({fen,at,moves,pick}));
      if(safe.length)store?.setItem(key,JSON.stringify(safe));
      else store?.removeItem(key);
    }catch{}
  }
  return {
    read(game){
      const found=recent.find(t=>t.fen===game.fen());
      if(!found)return null;
      const legal=game.moves({verbose:true}).map(m=>m.lan);
      return found.moves.every(m=>legal.includes(m))?found:null;
    },
    keep(game,moves,pick=0,detail={}){
      const fen=game.fen();
      const current={...detail,fen,at:Date.now(),moves:moves.slice(0,2),pick:moves[pick]?pick:0};
      recent=[current,...recent.filter(t=>t.fen!==fen)].slice(0,12);
      persist();
      return current;
    },
    forget(){recent=[];persist()}
  };
}

// Resolve both candidates from the same starting board. A sequential reply,
// when explicitly requested, is instead resolved after applying the first.
function resolve(game,word,prefix=''){
  const legal=game.moves({verbose:true}),raw=clean(word);
  const norm=raw.toLowerCase().replace(/(\d)\s*(?:to|-|x)?\s*([a-h])/,'$1$2').replace('=','');
  const kind=Object.keys(names).find(k=>new RegExp('\\b'+names[k]+'(?:\\s+to)?\\s*$','i').test(prefix));
  let moves=legal.filter(m=>clean(m.san)===raw||m.lan===norm);
  if(kind&&/^[a-h][1-8]$/.test(norm))moves=legal.filter(m=>m.to===norm&&m.piece===kind);
  else if(!moves.length)moves=legal.filter(m=>clean(m.san).toLowerCase().replace('=','')===norm);
  // Never infer a particular promotion piece from an omitted suffix.
  if(!moves.length&&/^[a-h][18]$/.test(norm))moves=legal.filter(m=>m.to===norm&&m.promotion&&!m.captured);
  return moves.length===1?moves[0]:null;
}
const clarify=text=>({type:'clarify',text});
const needPair=()=>clarify('Which two moves? Give me two legal choices from this board, separated by “or”.');
const promptFor=word=>clarify('I can’t identify '+word+' as one legal move here. Check whose turn it is, the starting square and any promotion piece.');
function refer(q,count,pick){
  if(/\b(first|former|option (?:a|1)|line (?:a|1)|number one|#1)\b/i.test(q))return 0;
  if(/\b(second|latter|option (?:b|2)|line (?:b|2)|number two|#2)\b/i.test(q))return 1;
  if(/\b(other (?:one|move|line|idea|option)|the other|alternative|instead of that)\b/i.test(q))return count===2?1-pick:1;
  return -1;
}
export function dialogueRequest(game,raw,context,played){
  const q=raw.trim().replace(/[?!.,]+$/,'').replace(/[–—]/g,'-');
  const words=[...q.matchAll(marker)];
  const moves=context?.moves||[],pick=context?.pick||0;
  const which=refer(q,moves.length,pick);
  const detail=simpler.test(q)?'simple':counters.test(q)?'counter':'why';
  const follow=(i=pick,style=detail)=>i>=moves.length?needPair():{type:'compare',moves,pick:i,detail:style};
  if(/^(forget|reset|clear) (?:this |our |the )?(?:conversation|chat|context|memory)$/i.test(q))return {type:'forget'};
  if(words.length>=2){
    const isLine=(replyWords.test(q)||/\b(then|followed by|after|line goes|sequence|responds?|replies)\b|\.\.\./i.test(q))&&!compare.test(q);
    if(words.length>2&&!isLine&&compare.test(q))return clarify('Choose two moves at a time so I can check both at the same depth.');
    if(words.length===2||isLine){
      if(!isLine&&!compare.test(q)&&strategyIntent(q)?.square)return null;
      const g=new Chess(game.fen()),found=[];
      if(words.length>6)return clarify('Give me up to six moves in order. I can check the next part after that.');
      for(const word of words){
        const m=resolve(g,word[0],q.slice(0,word.index));
        if(!m)return promptFor(word[0]);
        found.push(m.lan);
        if(isLine)g.move(m.lan);
      }
      if(isLine)return {type:'line',moves:found};
      if(found[0]===found[1])return clarify('Those describe the same move. Which other move would you like to test?');
      return {type:'compare',moves:found,detail:'both'};
    }
  }
  if(words.length===1){
    const word=words[0],before=q.slice(0,word.index);
    const reply=replyWords.test(q)||(/\b(white|black)\b/i.test(before)&&before.toLowerCase().includes(color(other(game.turn())).toLowerCase()));
    if(reply&&moves.length){
      const first=moves[which<0?pick:which];
      if(!first)return needPair();
      const after=new Chess(game.fen());after.move(first);
      const m=resolve(after,word[0],before);
      return m?{type:'line',moves:[first,m.lan]}:promptFor(word[0]);
    }
    if(strategyIntent(q)?.square)return null;
    const move=resolve(game,word[0],before);
    if(!move)return null;
    if(compare.test(q)&&/\b(compar\w*|vs|versus|prefer|instead of|rather than|better than|worse than|stronger than|or)\b/i.test(q)){
      const base=/(?:my move|I played|the game)/i.test(q)?played?.lan:moves[which<0?pick:which]||played?.lan;
      if(!base)return {type:'try',move:move.lan};
      if(base===move.lan)return needPair();
      return {type:'compare',moves:[base,move.lan],detail:'both'};
    }
    if(moves.includes(move.lan)&&/\b(why|explain|how|what about|what if|what does|what.s|tell me)\b/i.test(q))return follow(moves.indexOf(move.lan));
    return null;
  }
  if(which>=0)return follow(which);
  if(/\b(?:what (?:did|were) we (?:discuss|compare|studying|looking at)|recap|remind me|both again|compare (?:them|both|these|those)|which (?:one |move )?(?:is )?(?:better|stronger|would you|do you)|which should i (?:play|choose)|better practical choice|which do you recommend|pick one|your recommendation)\b/i.test(q))
    return moves.length?follow(pick,moves.length===2?'both':'why'):needPair();
  if(!moves.length)return null;
  if(/\b(chase|chases|drive away|kick|kicks|goes after|go after|attacks? (?:the|my|it|that))\b/i.test(q)&&/(?:\bit\b|\bthey\b|\bhe\b|\bshe\b|opponent|after|my (?:bishop|rook|knight|queen|pawn))/i.test(q)){
    const g=new Chess(game.fen()),m=g.move(moves[pick]);
    const chasers=g.moves({verbose:true}).filter(reply=>{
      if(reply.to===m.to)return false;
      const candidate=new Chess(g.fen());candidate.move(reply.lan);
      return candidate.attackers(m.to,reply.color).includes(reply.to);
    });
    const pawns=chasers.filter(r=>r.piece==='p');
    const options=pawns.length===1?pawns:chasers;
    if(options.length===1)return {type:'line',moves:[m.lan,options[0].lan]};
    if(options.length>1)return clarify('After '+m.san+', '+color(g.turn())+' could attack '+m.to+' with '+options.slice(0,4).map(r=>r.san).join(', ')+'. Ask “What if they play '+options[0].san+'?” to test it.');
    return follow(pick,'counter');
  }
  if(/\b(?:they|opponent|he|she|black|white) (?:can |could )?(?:takes?|captures?|recaptures?)\b|\b(?:takes?|captures?|recaptures?) (?:it|that|back|the (?:bishop|knight|piece|pawn|rook|queen))\b/i.test(q)){
    const g=new Chess(game.fen()),m=g.move(moves[pick]);
    const captures=g.moves({verbose:true}).filter(r=>r.captured&&(r.to===m.to||r.flags.includes('e')&&m.piece==='p'&&m.to[0]===r.to[0]));
    if(!captures.length)return clarify('After '+m.san+', '+color(g.turn())+' cannot legally capture the '+names[m.promotion||m.piece]+' on '+m.to+' immediately.');
    if(captures.length>1)return clarify('After '+m.san+' there are several captures. Ask “What if they play '+captures[0].san+'?” or choose '+captures.slice(1).map(r=>r.san).join(', ')+'.');
    return {type:'line',moves:[m.lan,captures[0].lan]};
  }
  if(/\b(?:did you mean|what about)\b/i.test(q)&&strategyIntent(q))return null;
  if(simpler.test(q)||/^(?:(?:can|could|would) you (?:please )?)?(?:why|explain why|explain that move|why does it work|what does the move do|why would you play (?:it|that)|what is the idea|more detail|why (?:so|that|this|it|that move|this move|does that work|is that better|is it better|would I do that|not)|tell me more|explain(?: that| it| more)?|what does (?:that|it) do|what.s the idea behind (?:that|it)|what makes (?:it|that) (?:good|better|bad)|go on|how come|what do you mean|is (?:it|that) (?:good|bad|safe|better)|show me)$/i.test(q))return follow();
  if(counters.test(q)&&!strategyIntent(q)&&!/\bmy (?:game|review)|\bmy opponent.s king/i.test(q))return follow();
  return null;
}

// When a local browser model is already installed, it can interpret unfamiliar
// phrasing. The only accepted outputs are known actions and legal move IDs.
// All chess advice and every line still come from the board and Crownforge.
const intents={
  plan:{type:'plan'},activity:{type:'plan',focus:'activity'},safety:{type:'plan',focus:'safety'},
  center:{type:'plan',focus:'center'},pawns:{type:'plan',focus:'pawns'},outpost:{type:'plan',focus:'outpost'},
  trade:{type:'plan',focus:'trade'},endgame:{type:'plan',focus:'endgame'},openings:{type:'openings'},
  threats:{type:'threats'},training:{type:'personal'},best:{type:'best'},played:{type:'played'}
};
export async function localInterpret(game,q,context,signal,api=globalThis.LanguageModel){
  if(!api?.availability||signal?.aborted)return null;
  const ctrl=new AbortController();
  let session;
  const stop=()=>ctrl.abort();
  signal?.addEventListener('abort',stop,{once:true});
  const timer=setTimeout(stop,6000);
  try{
    const parse=async()=>{
      const options={expectedInputs:[{type:'text',languages:['en']}],expectedOutputs:[{type:'text',languages:['en']}]};
      if(await api.availability(options)!=='available'||ctrl.signal.aborted)return null;
      session=await api.create({...options,signal:ctrl.signal});
      if(ctrl.signal.aborted){session.destroy();return null}
      const legal=game.moves({verbose:true}),history=context?.moves||[];
      const prompt=[
        'Classify this English chess question. Return just one label, or one or two legal move IDs separated by a space when the user names specific move choices. No prose.',
        'Labels: '+Object.keys(intents).join(', ')+', simpler, first, second, counter, unknown. Use unknown for non-chess questions.',
        'Legal moves, listed as ID=notation: '+legal.map(m=>m.lan+'='+m.san).join(', '),
        'Playing as '+color(game.turn())+'. Previous choices: '+history.join(' ')+'; most recent: '+(history[context?.pick]||'none'),
        'Question: '+JSON.stringify(q.slice(0,200))
      ].join('\n');
      const result=(await session.prompt(prompt,{signal:ctrl.signal})).trim().toLowerCase();
      if(Object.hasOwn(intents,result))return {...intents[result]};
      if(history.length&&['simpler','first','second','counter'].includes(result)){
        const pick=result==='first'?0:result==='second'?1:context.pick;
        if(history[pick])return {type:'compare',moves:history,pick,detail:result==='simpler'?'simple':result==='counter'?'counter':'why'};
      }
      const moves=result.split(/\s+/);
      if(moves.length<=2&&new Set(moves).size===moves.length&&moves.every(id=>legal.some(m=>m.lan===id)))
        return moves.length===2?{type:'compare',moves,detail:'both'}:{type:'try',move:moves[0]};
      return null;
    };
    return await Promise.race([parse(),new Promise(resolve=>ctrl.signal.addEventListener('abort',()=>resolve(null),{once:true}))]);
  }catch{return null}
  finally{
    clearTimeout(timer);signal?.removeEventListener('abort',stop);
    try{session?.destroy()}catch{}
  }
}

// Describe a concrete difference between candidates. Look for a piece now
// under pressure that defends a *second* target on the original attacker's side.
export function idea(fen,uci){
  const g=new Chess(fen),m=g.move(uci),us=m.color,them=other(us);
  const pieces=g.board().flat().filter(Boolean);
  const moved=names[m.promotion||m.piece],targets=pieces.filter(p=>p.color===them&&p.type!=='k'&&g.attackers(p.square,us).includes(m.to));
  const first='Move the '+names[m.piece]+' from '+m.from+' to '+m.to+'.';
  const attacked=targets.find(p=>p.type!=='p')||targets[0];
  let short,extra='',target=attacked?.square;
  if(g.isCheckmate())short='This is checkmate. The king has no legal escape.';
  else if(g.isStalemate())short='This is stalemate. The opponent has no legal move and the game is drawn.';
  else if(g.isDraw())short='This position is a draw.';
  else if(m.san.startsWith('O-O'))short='Castling shifts your king to the '+(m.isKingsideCastle()?'kingside':'queenside')+' and brings your rook toward the center.';
  else if(m.promotion)short='Promote to a '+moved+(g.inCheck()?' with check.':'.');
  else if(m.captured)short='Take the '+names[m.captured]+(m.flags.includes('e')?' en passant':' on '+m.to)+(g.inCheck()?' with check.':'.');
  else if(g.inCheck())short='This gives check, so '+color(them)+' must deal with it immediately.';
  else if(attacked){
    short='Your '+moved+' attacks the '+names[attacked.type]+' on '+attacked.square+'.';
    const covered=pieces.find(p=>p.color===them&&p.type!=='k'&&p.square!==attacked.square&&
      g.attackers(p.square,them).includes(attacked.square)&&g.attackers(p.square,us).some(s=>s!==m.to));
    if(covered)extra='That '+names[attacked.type]+' helps defend '+covered.square+', which your '+names[g.get(g.attackers(covered.square,us).find(s=>s!==m.to)).type]+' also attacks.';
    else{
      const guards=g.attackers(attacked.square,them);
      if(!guards.length)extra='It has no direct defender. Check for a counterattack before capturing.';
      else if(guards.length===1)extra='Only the '+names[g.get(guards[0]).type]+' on '+guards[0]+' covers it.';
      else extra='It is covered from '+guards.join(' and ')+'.';
    }
  }else{
    const squares=['d4','e4','d5','e5'].filter(s=>g.attackers(s,us).includes(m.to));
    if(squares.length)short='Your '+moved+' now covers '+squares.join(' and ')+ ' in the center.';
    else if(['d4','e4','d5','e5'].includes(m.to))short='Your '+moved+' takes space in the center.';
    else short=first;
  }
  const answer=g.moves({verbose:true}).find(r=>r.to===m.to&&r.captured);
  if(answer&&!g.isGameOver())extra=[extra,'Check the possible capture '+answer.san+' before committing.'].filter(Boolean).join(' ');
  return {san:m.san,short,extra,marks:[m.to,target].filter(Boolean),first};
}
export function contrast(fen,results,{pick,detail='both'}={}){
  const us=new Chess(fen).turn(),them=other(us);
  const lines=results.map(r=>{
    const g=new Chess(fen),note=idea(fen,r.pv[0]);
    const sans=r.pv.slice(0,3).map(move=>g.move(move).san);
    return {...note,sans,r};
  });
  const [a,b]=lines,first=a.san,second=b?.san;
  const better=b&&b.r.score>a.r.score?1:0;
  const chosen=(pick===0||(pick===1&&b))?pick:better;
  const selected=lines[chosen];
  const response=branch=>{
    const [first,reply,third]=branch.sans;
    if(!reply)return '';
    const g=new Chess(fen);g.move(first);
    const r=idea(g.fen(),branch.r.pv[1]);
    const action=r.short.replace(/^Your /,color(them)+'’s ').replace(/^Move the /,color(them)+' moves the ').replace(/^Take the /,color(them)+' takes the ').replace(/^Promote to /,color(them)+' promotes to ').replaceAll('your ',color(them)+'’s ');
    return color(them)+' can answer '+first+' with '+reply+'. '+action+(third?' Then consider '+third+'.':'');
  };
  let verdict='';
  if(b){
    const separation=Math.abs(a.r.score-b.r.score);
    if(a.r.mate!==null||b.r.mate!==null){
      verdict=lines.map(l=>l.r.mate===null?'Crownforge found no forced mate after '+l.san+' at this depth.':
        'After '+l.san+', '+color(l.r.mate>0?us:them)+' has mate in '+Math.abs(l.r.mate)+' from the starting position.').join(' ');
    }else if(separation<35)verdict=first+' and '+second+' are close at this depth. Look at which plan you would rather play.';
    else verdict='For '+color(us)+', Crownforge favors '+lines[better].san+' by about '+(separation/100).toFixed(2)+' pawns of evaluation at this depth.';
  }
  const explanation=branch=>[branch.san+' · '+branch.short,branch.extra].filter(Boolean).join(' ');
  const marks=detail==='both'?lines.flatMap(l=>l.marks):selected.marks;
  let text;
  if(detail==='both')text=[verdict,...lines.map(explanation)].filter(Boolean).join('\n\n');
  else if(detail==='simple')text=selected.san+' · '+[...new Set([selected.first,selected.short])].join(' ')+(selected.sans[1]?' Watch for '+selected.sans[1]+'.':'');
  else if(detail==='counter')text=response(selected)||explanation(selected);
  else text=[explanation(selected),response(selected),b?'By comparison, '+lines[1-chosen].san+' has a different idea. '+lines[1-chosen].short:''].filter(Boolean).join('\n\n');
  return {text,marks:[...new Set(marks)],chosen};
}
