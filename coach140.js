import { Chess } from "./assets/chess.mjs";
import { analyze, legalPosition } from "./engine140.js";
import { strategyIntent, strategy, lineInsight } from "./strategy141.js";
import { dialogueMemory, dialogueRequest, localInterpret, contrast } from "./dialogue142.js";
import { books } from "./books.js?v=65";
import { coachDailyPlan } from "./coach-focus153.js";
import { openingCoachPlan, openingSparringContext } from "./opening-coach182.js";

// Local coaching combines a legal move tree, engine comparisons, and the
// Academy's existing per-profile records. Chat text never goes to an API.
const names={k:"king",q:"queen",r:"rook",b:"bishop",n:"knight",p:"pawn"};
const side=c=>c==="w"?"White":"Black";
const other=c=>c==="w"?"b":"w";
const day=()=>Math.floor(Date.now()/86400000);
const rowList=v=>Array.isArray(v)?v.filter(x=>x && typeof x==="object"):[];
function read(key){
  try{return JSON.parse(localStorage.getItem(key));} catch {return null;}
}
let example;
function memory(){
  const id=globalThis.academyLocalProfile;
  const reviews=rowList(read("gm84:"+id+":memory85"));
  // The preloaded Opera Game is an example, not personal evidence.
  if(!example){
    const game=new Chess();
    example=books[0].line.split(" ").map(m=>game.move(m).lan).join(" ");
  }
  const demo=new Set(reviews.filter(g=>g.moves===example).map(g=>g.source));
  const cards=rowList(read("gm-drills66:"+(id||"guest"))?.cards).filter(c=>!demo.has(c.source));
  const games=reviews.filter(g=>!demo.has(g.source) && g.day<=day() && g.all?.n>0 && Number.isFinite(g.all.score))
    .sort((a,b)=>b.day-a.day).slice(0,20);
  return {cards,games};
}
export function latestPosition(){
  if(!globalThis.inMatch){
    const {cards,games}=memory();
    for(const c of [...games.map(g=>g.turn).filter(Boolean),...cards.reverse()]){
      try {
        const g=coachPosition(c.fen), color=g.turn();
        const played=g.move(c.san).san;
        return {fen:c.fen,played,side:color,title:"From your game review"};
      } catch {}
    }
  }
  const demo=new Chess();
  for(const m of ["e4","e5","Bc4","Nc6","Qh5","Nf6"])demo.move(m);
  return {fen:demo.fen(),side:"w",title:"Practice • White to move"};
}

const habits={
  mate:"Trace the king’s exits, then look for a protected checking piece.",
  capture:"List every capture and calculate the strongest recapture before committing.",
  check:"Try every check and calculate the best escape, block or capture.",
  blunder:"Before moving, find your opponent’s strongest check or capture against your intended move."
};
const topics={mate:"mates in one",capture:"captures",check:"checks",blunder:"blunders"};
export function personalPlan({cards,games},openings=false){
  if(openings)return openingCoachPlan(games).text;
  const pending=cards.filter(c=>!c.solved || (Number.isInteger(c.dueDay)&&c.dueDay<=day()));
  const n=games.length;
  const issues=Object.keys(habits).map(key=>{
    let affected=0,total=0,missed=0;
    for(const g of games){
      const pair=key==="blunder"?[g.all.n,g.blunders]:g.coach99?.[key];
      if(!Array.isArray(pair) || !pair.every(x=>Number.isInteger(x)&&x>=0) || pair[1]>pair[0])continue;
      if(pair[1]>0)affected++;
      total+=pair[0];missed+=pair[1];
    }
    return {key,affected,total,missed};
  }).sort((a,b)=>b.affected-a.affected||b.missed-a.missed);
  const {key,missed,total}=issues[0];
  const focus=missed?topics[key]:"piece safety";
  const history=missed?"Across "+n+" reviewed game"+(n===1?"":"s")+", I counted "+(key==="blunder"?missed+" blunders in "+total+" moves.":"misses on "+missed+" of "+total+" chances involving "+focus+"."):
    n?"No recurring miss is clear in the available review data.":"Review a completed game and choose your side so I can personalize your next session.";
  const drill=pending.length?"Retry "+Math.min(2,pending.length)+" of your "+pending.length+" pending review position"+(pending.length===1?"":"s")+" without hints.":"Solve two puzzles on "+focus+".";
  return history+" "+habits[missed?key:"blunder"]+"\n\nToday · 8 minutes\n3 min · "+drill+"\n3 min · Rehearse one alternative on this board.\n2 min · Cover the line and explain the key threat from memory.";
}

// FEN rights are historical. Require matching pieces, never infer rights.
function coachRights(game){
  for(const color of ["w","b"]){
    const {k,q}=game.getCastlingRights(color);
    if(!k&&!q)continue;
    const owns=(file,type)=>{
      const p=game.get(file+(color==="w"?"1":"8"));
      return p?.color===color&&p.type===type;
    };
    if(!owns("e","k")||(k&&!owns("h","r"))||(q&&!owns("a","r")))return false;
  }
  return true;
}
function coachPosition(fen){
  const game=legalPosition(fen),rights=fen.trim().split(/\s+/)[2]??"-";
  if((rights!=="-"&&(!/^[KQkq]+$/.test(rights)||new Set(rights).size!==rights.length))||!coachRights(game))
    throw Error("Inconsistent castling rights.");
  return game;
}

const castlePrompt=()=>({type:"clarify",text:"Which castling move do you mean? Use O-O or O-O-O without spaces."});
// Castling can be the goal of one ordinary move or an explicit comparison.
// Consume the whole question. Neither choice changes the other's root.
function preparationQuestion(form){
  // Separate one timing or purpose clause. Still require the entire remaining
  // question to name one move or an explicit choice at this position.
  const qualified=form.replace(/\b(castle|castling) (?:on the )?(?:kingside|queenside|short|long|ks|qs)$/i,"$1");
  const text=qualified===form?form.replace(/ (?:kingside|queenside) castling$/i," castling"):qualified;
  const timing=/(?:before (?:castling|I castle)|(?:even )?if I (?:want|plan|intend|hope) to castle(?: later| soon)?)/i;
  const front=new RegExp("^"+timing.source+",? ","i");
  const end=new RegExp(",? "+timing.source+"$","i");
  // A comma can separate a complete move question from its purpose.
  // Keep beneficiaries explicit so an opponent never becomes the speaker.
  const goal=/(?:prepare (?:for )?|get ready for |clear the way for )castling|(?:prepare|get ready) to castle/i;
  const prep=new RegExp(",? (?:as a way )?(?:to )?(?:(?:help|allow|enable|let) (?:me |us )?(?:to )?)?(?:"+goal.source+")$","i");
  const intro=new RegExp("^to (?:"+goal.source+"), ","i");
  const purpose=/,? (?:as a way )?(?:(?:to )?(?:help|enable|allow|support) |for |towards? |in preparation for )castling$/i;
  const castle=/,? (?:(?:in order )?to |so (?:that )?I can |(?:to )?(?:help|allow|enable|let) (?:me |us )(?:to )?)castle$/i;
  const aim=/^(?:(?:in order )?to castle|in preparation for castling|I (?:want|plan|intend|hope|would like) to castle|I'd like to castle|my (?:goal|plan) is to castle)(?: later| soon)?[.,:;] /i;
  const later=/ first,? (?:and )?then (?:I )?castle(?: later)?$/i;
  const clause=[front,end,intro,aim,later,prep,purpose,castle,/,? make castling easier$/i].find(re=>re.test(text));
  return clause?text.replace(clause,"").trim():null;
}

// Classify the current question independently of how the goal was phrased.
// A comparison is two candidates at one root, never a two-ply sequence.
function ordinaryRequest(main,count){
  main=main.replace(/^(?:should|can|could|would|may) I /i,"");
  const action=/^(?:play|try|move|playing|moving|trying|start(?:ing)? with|begin(?:ning)? with|develop with|go with) /i;
  const evaluation=/^(?:how (?:does|would) @ (?:look|work|fare)|how (?:good|safe|useful|strong|sound) is @|what do you think (?:of|about) @|how (?:is|about) @|(?:evaluate|assess|analyze|consider) @)$/i;
  const pair=/^(?:compare |play |would you choose |which (?:one )?is (?:better|safer|stronger),? )?@,? (?:or|and|vs\.?|versus|against|with) @(?:,? which is (?:better|stronger))?$/i;
  const choice=/^between @ and @,? (?:which(?: one| move)? (?:should I (?:choose|play|pick)|is (?:better|best|safer))|what should I play)$/i;
  const lead=/^(?:what about|how about|(?:do|would) you (?:recommend|suggest)|is|would|should|does|will|can|could) /i;
  const stem=main.replace(lead,"").replace(action,"");
  if(count===2)return pair.test(main)||choice.test(main)||/^@,? or @$/i.test(stem);
  const single=/^@(?: first| make sense|(?: be)? worth (?:playing|trying|considering)|(?: be)? (?:a )?(?:good|useful|safe|best|sensible|reasonable|helpful|necessary|smart|sound|solid|better|wise)(?: (?:first )?(?:move|idea|choice|step|option))?)?$/i;
  return single.test(stem)||evaluation.test(main.replace(/\b(?:playing|moving|trying) @/i,"@"));
}

function preparation(game,body,select){
  const notation=/\b(?:[a-h][1-8]\s*(?:to|-)?\s*[a-h][1-8][qrbn]?|(?:[kqrbn][a-h1-8]?x?|[a-h]x)?[a-h][1-8](?:=?[qrbn])?)\b[+#]?/gi;
  const tokens=body.match(notation);
  if(!tokens||tokens.length>2)return null;
  const main=preparationQuestion(body.replace(notation,"@"));
  if(!main||!ordinaryRequest(main,tokens.length))return null;
  if(game.isGameOver())return {type:"clarify",text:"The game is over."};
  const legal=game.moves({verbose:true}).filter(m=>!m.isKingsideCastle()&&!m.isQueensideCastle());
  const choices=tokens.map(raw=>{
    const token=raw.replace(/(\d)\s*(?:to|-)?\s*([a-h])/i,"$1$2");
    return legal.find(m=>m.lan===token.toLowerCase()||m.san===token||m.san.replace(/[+#]$/,"")===token);
  });
  if(choices.some(m=>!m))return {type:"illegal"};
  if(choices.length===1)return select(choices);
  if(choices[0]===choices[1])return castlePrompt();
  return {type:"compare",moves:choices.map(m=>m.lan),detail:"both"};
}

function castlingGuide(game){
  const {k,q}=game.getCastlingRights(game.turn());
  if(!k&&!q)return "You have no castling rights left. Look for another way to shelter your king.";
  const available=game.moves().some(san=>san.startsWith("O-O"));
  return (available?"":"You cannot castle on this move. ")+
    "Castle when the new square gives your king better shelter. Clear the squares between king and rook. Neither piece may have moved. Your king cannot start in check, cross an attacked square or land on one. Move the king two squares toward the rook and place the rook on the square the king crossed.";
}

function castleRequest(game,raw,select,context){
  const text=raw.replace(/[‐‑‒–—−﹣－]/g,"-");
  if(!/\b(?:castle|castles|castling)\b|\b[o0](?:\s*[-/]\s*[o0]|\s+[o0])\b/i.test(text))return null;
  const q=text.trim().replace(/[\s?!.,;:]+$/,"").replace(/\s+/g," ")
    .replace(/\b(king|queen|k|q)(?:['’]s)?\s*-?\s*side\b/gi,(_,w)=>/^k/i.test(w)?"kingside":"queenside");
  const san=/\b(?:o-o(?:-o)?|0-0(?:-0)?)\b/gi;
  const parts=q.match(san)||[];
  const canonical=q.replace(san,s=>s.toUpperCase().replace(/0/g,"O"));
  // An explicit reference needs a real choice on this board. Never use
  // a previous game move to fill an empty or incomplete comparison.
  const ref=canonical.match(/^compare (that(?: move)?|it|(?:the )?(?:first|second)(?: move| one)?) (?:with|to|against|vs\.?|versus) (O-O(?:-O)?)([+#]?)$/i);
  if(ref){
    const index=/first/i.test(ref[1])?0:/second/i.test(ref[1])?1:context?.pick??0;
    const base=context?.moves?.[index];
    if(!base||(context.fen&&context.fen!==game.fen())||game.isGameOver())return castlePrompt();
    const legal=game.moves({verbose:true});
    const next=legal.find(m=>ref[3]?m.san===ref[2]+ref[3]:m.san.replace(/[+#]$/,"")===ref[2]);
    if(!next||next.lan===base||!legal.some(m=>m.lan===base))return castlePrompt();
    return {type:"compare",moves:[base,next.lan],detail:"both"};
  }
  // Only pass complete pairs or lines to the contextual parser. Never let
  // it invent a missing alternative from a previous choice.
  if(q.includes("@"))return castlePrompt();
  const shape=canonical.replace(/\b(?:O-O(?:-O)?|[a-h][1-8][a-h][1-8][qrbn]?|(?:[kqrbn][a-h1-8]?x?|[a-h]x)?[a-h][1-8](?:=?[qrbn])?)\b[+#]?/gi,"@");
  const pair=/^(?:compare |what about |should I play )?@,? (?:or|and|vs\.?|versus|against|with|to|instead of) @(?:,? which is (?:better|stronger))?$/i;
  const line=/^(?:after |line goes )?@(?:,? (?:then |followed by )?@){1,5}$/i;
  if(parts.length&&(pair.test(shape)||(line.test(shape)&&/\b(?:after|then|followed by|line goes)\b/i.test(shape))))
    return {raw:canonical};

  // Consume the entire request, including actor and any direction label.
  const prefix=q.match(/^(?:(?:can|could|should|may|would) (I|white|black) |(?:what if |if )?(I|white|black) (?:plays? |(?=castles?\b)))/i);
  const actor=prefix?.[1]||prefix?.[2];
  if(actor&&!/^I$/i.test(actor)&&actor.toLowerCase()!==side(game.turn()).toLowerCase())
    return {type:"clarify",text:side(game.turn())+" is next to move."};
  const body=q.slice(prefix?.[0].length||0).replace(/ (?:right now|now|here|in this position)$/i,"");
  const wing=w=>/^(?:k|short)/i.test(w)?"O-O":"O-O-O";
  let target;
  if(parts.length){
    if(parts.length!==1)return castlePrompt();
    target=parts[0].toUpperCase().replace(/0/g,"O");
    const form=body.replace(san,"@");
    const request=form.match(/^(?:(?:castle|play|try|explain|why|what about|what if|after) )?@[+#]?(?: ?\((king|queen|ks|qs|k|q|kingside|queenside|short|long)\))?$/i);
    const labeled=form.match(/^castle:? (ks|qs|k|q|kingside|queenside|short|long) @[+#]?$/i);
    const label=request?.[1]||labeled?.[1];
    if((!request&&!labeled)||(label&&wing(label)!==target))return castlePrompt();
    if(!actor&&/^(?:explain|why|what about|what if|after) /i.test(form))return {raw:canonical};
  }else{
    const move=preparation(game,body,select);
    if(move)return move;
    const direct=body.match(/^(?:castles?|castling)(?: (?:on |to )?(?:the )?(short|long|k|q|ks|qs|kingside|queenside))?$/i);
    const availability=/^still castle$/i.test(body)&&!!actor||
      !actor&&/^(?:is castling (?:legal|allowed|possible)|am I allowed to castle|is it (?:legal|possible) (?:for me )?to castle)$/i.test(body);
    if(!direct&&!availability){
      const advice=/^(?:how|when|why) (?:should|can|do|would) I (?:castle|(?:prepare|get ready) (?:for castling|to castle))$/i;
      const general=/^(?:what should I (?:do|play) before castling|how does castling work|what is castling|(?:when )?is castling (?:safe|good|a good idea)|is it (?:safe|a good idea) to castle|what (?:is|are) the (?:point|benefits|rules) of castling)$/i;
      if(advice.test(body)||general.test(body))
        return {type:"plan",focus:"safety",guide:castlingGuide(game)};
      // A safety keyword alone cannot make an incomplete move request safe.
      const plan=strategyIntent(q);
      const purpose=/^(?:castles?|castling) (?:for (?:my |the )?king(?:['’]s)? (?:safety|shelter)|to (?:protect|defend|shield) (?:my |the )?king)$/i;
      const discussion=/^(?:what about |how is |is |how (?:can|do) I )?(?:my |the )?(?:king(?:['’]s)? (?:safety|shelter|safe)|kingside safe|(?:protect|defend|shield) (?:my |the )?king) (?:before|after|for|when) castling$/i;
      const rights=/^(?:(?:what are|explain|do I have) )?(?:my |the )?castling rights$/i;
      if(plan?.focus==="safety"&&(purpose.test(body)||discussion.test(body)||rights.test(body)))return plan;
      return castlePrompt();
    }
    if(direct?.[1])target=wing(direct[1]);
  }
  if(game.isGameOver())return {type:"clarify",text:"The game is over. No castle is available."};
  const castles=game.moves({verbose:true}).filter(m=>m.isKingsideCastle()||m.isQueensideCastle());
  if(target)return select(castles.filter(m=>m.san.replace(/[+#]$/,"")===target));
  const who=side(game.turn());
  if(!castles.length)return {type:"illegal",text:who+" has no legal castling move in this position."};
  const label=m=>(m.isKingsideCastle()?"kingside":"queenside")+" ("+m.san+")";
  if(castles.length===1)return {...select(castles),guide:who+" can castle only "+label(castles[0])+"."};
  return {...select(castles),text:who+" can castle on either side. Choose "+castles.map(label).join(" or ")+" to analyze that move."};
}

// Resolve the user's move against legal candidates. Never turn an unknown
// move into an engine recommendation or silently guess a promotion.
export function question(game,raw,context,played) {
  if(!coachRights(game))return {type:"clarify",text:"Check the castling rights and the king and rook positions."};
  const castle=castleRequest(game,raw,select,context);
  if(castle?.type)return castle;
  if(castle)raw=castle.raw;
  const dialogue=dialogueRequest(game,raw,context,played);
  if(dialogue)return dialogue;
  const q=raw.trim().replace(/[?!.,]+$/g,"").replace(/[–—]/g,"-");
  const legal=game.moves({verbose:true});
  const explicit=q.match(/\b(?:[a-h][1-8]\s*(?:to|-|x)?\s*[a-h][1-8][qrbn]?|(?:[kqrbn][a-h1-8]?x?|[a-h]x)?[a-h][1-8](?:=?[qrbn])?|[o0]-[o0](?:-[o0])?)[+#]?\b/i);
  function select(candidates){
    if(candidates.length===1)return {type:"try",move:candidates[0].lan};
    if(candidates.length)return {type:"choose",choices:candidates.map(m=>m.san)};
    return {type:"illegal"};
  }
  const intent=strategyIntent(q);
  if(intent?.square)return intent;
  if(explicit){
    const san=explicit[0].replace(/[+#]/g,"").replace(/0/g,"O");
    const norm=san.toLowerCase().replace(/(\d)\s*(?:to|-|x)?\s*([a-h])/,"$1$2").replace("=","");
    const named=Object.keys(names).find(k=>q.toLowerCase().includes(names[k]+" "));
    if(named && /^[a-h][1-8]$/i.test(san))return select(legal.filter(m=>m.to===norm && m.piece===named));
    let candidates=legal.filter(m=>m.san.replace(/[+#]/g,"")===san || m.lan===norm);
    if(!candidates.length)candidates=legal.filter(m=>m.san.toLowerCase().replace(/[+#=]/g,"")===norm);
    if(!candidates.length && /^[a-h][1-8]$/i.test(san)){
      const piece=Object.keys(names).find(k=>q.toLowerCase().includes(names[k]));
      if(piece || /take|capture|to |play /i.test(q)) candidates=legal.filter(m=>m.to===norm && (!piece||m.piece===piece) && (!/take|capture/i.test(q)||m.captured));
    }
    return select(candidates);
  }
  if(/\b(openings?|repertoire|style)\b/i.test(q)) return {type:"openings"};
  if(/\b(what next|what happens next|and then|continue|next move in the line)\b/i.test(q))return {type:"next"};
  if(intent && !/\b(my games|practice|training|blunder\w*|my move|did I|mistake)\b/i.test(q) &&
    (intent.focus==="safety" || !/\b(hanging|under attack|undefended|threatened)\b/i.test(q)))return intent;
  if(/\b(weak\w*|improv\w*|training|train|progress|patterns?|daily|games|elo|rating|stuck|practice|1000)\b/i.test(q))return {type:"personal"};
  if(/\b(capture|take|takes|recapture|sacrifice)\b/i.test(q) && !/why|best/i.test(q))return select(legal.filter(m=>m.captured));
  if(/\b(castle|castling)\b/i.test(q))return castlePrompt();
  if(/\b(blunder\w*|mistake|lose|lost|my move|i play(?:ed)?|wrong|bad|instead)\b/i.test(q))return {type:"played"};
  if(/\b(threat\w*|attack\w*|hang\w*|undefended|danger|defen\w*)\b/i.test(q))return {type:"threats"};
  if(/\b(plan|goal|strategy|strategic|teach|idea|position|long.term|focus)\b/i.test(q))return {type:"plan"};
  if(/\b(why|best|move|play|evaluate|analyse|analyze|show|win|explain|mate|check|winning|next|stockfish|hint|how|line)\b/i.test(q))return {type:"best"};
  return {type:"help"};
}

function attacks(g) {
  const findings=[];
  for(const p of g.board().flat().filter(Boolean)){
    if(p.color!==g.turn())continue;
    const attackers=g.attackers(p.square,other(p.color));
    if(!attackers.length)continue;
    const defenders=g.attackers(p.square,p.color);
    findings.push("The "+names[p.type]+" on "+p.square+" is attacked from "+attackers.join(", ")+(defenders.length?" and covered from "+defenders.join(", "):" with no defender")+".");
  }
  return findings.length?findings.slice(0,3).join(" ")+" Check for pins before counting defenders.":"No "+side(g.turn())+" piece is under direct attack. Check for threats that take two moves.";
}
function effect(game,m){
  if(game.isCheckmate()){
    const king=game.board().flat().find(p=>p?.type==="k"&&p.color!==m.color);
    const nearby=game.attackers(m.to,king.color).includes(king.square);
    const defender=game.attackers(m.to,m.color)[0];
    if(nearby && defender)
      return "checkmates. The "+names[game.get(defender).type]+" on "+defender+" protects "+m.to+
        ", so the king cannot take the "+names[m.piece]+". There is no escape or other defense";
    return "checkmates. The king on "+king.square+" has no legal escape and no defense stops the check";
  }
  if(game.isStalemate())return "stalemates the opponent and draws";
  if(game.isDraw())return "reaches a drawn position";
  const details=[];
  if(m.san.startsWith("O-O"))details.push("castles, bringing the rook toward the center");
  if(m.captured)details.push("captures the "+names[m.captured]+(m.flags.includes("e")?" en passant":" on "+m.to));
  if(m.promotion)details.push("promotes to a "+names[m.promotion]);
  if(game.inCheck())details.push("gives check");
  const targets=game.board().flat().filter(p=>p && p.color!==m.color && p.type!=="k" && game.attackers(p.square,m.color).includes(m.to));
  if(targets.length){
    const important=targets.filter(p=>p.type!=="p");
    const fork=important.length>=2 || important.length && game.inCheck() && m.piece==="n" && m.san.includes("+") &&
      game.board().flat().some(p=>p && p.type==="k" && p.color!==m.color && game.attackers(p.square,m.color).includes(m.to));
    const phrase=(important.length?important:targets).slice(0,2).map(p=>"the "+names[p.type]+" on "+p.square).join(" and ");
    details.push((fork && important.length>=2?"forks ":"attacks ")+phrase+(fork&&important.length===1?" with a knight fork":""));
  }
  if(!details.length){
    const center=["e4","d4","e5","d5"].filter(s=>game.attackers(s,m.color).includes(m.to));
    if(center.length)details.push("puts pressure on "+center.join(" and "));
    else if(["e4","d4","e5","d5"].includes(m.to))details.push("occupies the center");
    else details.push("moves the "+names[m.piece]+" from "+m.from+" to "+m.to);
  }
  return details.join(" and ");
}

export function describe(fen,pv){
  const g=coachPosition(fen);
  const san=[],parts=[],values={p:1,n:3,b:3,r:5,q:9};
  let material=0;
  for(const uci of pv.slice(0,8)){
    const m=g.move(uci);
    san.push(m.san);
    if(parts.length<3){
      parts.push(m.san+" "+effect(g,m)+".");
      material+=(m.color==="w"?1:-1)*((values[m.captured]||0)+(m.promotion?values[m.promotion]-1:0));
    }
  }
  if(material && !/[#]/.test(san.slice(0,3).join(" ")))parts.push("In this sequence, "+(material>0?"White":"Black")+" gains about "+Math.abs(material)+" point"+(Math.abs(material)===1?"":"s")+" in material. Check for a recapture.");
  return {san,reason:parts.join(" ")};
}
function scoreText(r,color){
  if(r.mate!==null)return r.mate===0?"Checkmate":side(r.mate>0?color:other(color))+" mates in "+Math.abs(r.mate);
  const white=(color==="w"?1:-1)*r.score;
  return (white>0?"+":"")+(white/100).toFixed(2)+" for White";
}
function verdict(best,trial){
  const diff=best.score-trial.score;
  if(best.pv[0]===trial.pv[0])return "This matches the engine’s first choice.";
  if(trial.mate<0 && !(best.mate<0))return "This allows a forced mate in the engine line.";
  if(best.mate>0 && !(trial.mate>0))return "Stockfish found a forced mate in a different line.";
  if(trial.mate!==null||best.mate!==null)return "Compare the mating lines below.";
  if(diff<35)return "The two evaluations are close at this depth.";
  return "This costs about "+(diff/100).toFixed(1)+" pawns of evaluation compared with the top line.";
}

function add(parent,tag,text,cls=""){
  const e=document.createElement(tag);
  if(text!=null)e.textContent=text;
  if(cls)e.className=cls;
  parent.append(e);return e;
}
function button(parent,text,fn,cls=""){
  const b=add(parent,"button",text,cls);
  b.type="button";b.onclick=fn;return b;
}

// Feed local voices actual piece names in place of abbreviations like Nxf7+.
export function spoken(text){
  return text.replace(/\bO-O-O\b/g,'castle queenside').replace(/\bO-O\b/g,'castle kingside')
    .replace(/\b([KQRBN])?([a-h1-8]?)(x?)([a-h])([1-8])(?:=([QRBN]))?([+#]?)(?!\w)/g,
      (_,piece,origin,takes,file,rank,promo,end)=>
        [piece?names[piece.toLowerCase()]:'',origin,takes?'takes':piece?'to':'',
         file.toUpperCase(),rank,promo?'promotes to '+names[promo.toLowerCase()]:'',
         end==='#'?'checkmate':end==='+'?'check':''].filter(Boolean).join(' '));
}
export function mountCoach(host,options={}){
  const {allowed=()=>true,onStudy}=options;
  const ctx=options.fen?options:{...options,...latestPosition()};
  const root=document.createElement("section");
  root.className="coach140";
  host.replaceChildren(root);
  let live=true,running=null,utter=null,generation=0,lastTry=null;
  window.speechSynthesis?.getVoices?.();
  const safe=()=>live && !window.inMatch && allowed() && root.isConnected;
  const stopSpeech=()=>{if(utter)window.speechSynthesis?.cancel();utter=null;};
  function cleanup(){
    live=false;generation++;running?.abort();stopSpeech();
    window.removeEventListener("liveStart",lock);
    root.remove();
  }
  function lock(){
    if(!live)return;
    cleanup();
    host.textContent="Coaching is paused during online play.";
  }
  if(!safe()){lock();return cleanup;}
  let game;
  try{game=coachPosition(ctx.fen);}
  catch(error){
    root.textContent=error.message==="Inconsistent castling rights."?
      "This position cannot be analyzed. Check the castling rights and the king and rook positions.":
      "This position cannot be analyzed. Check both kings and the side to move.";
    return cleanup;
  }
  window.addEventListener("liveStart",lock);
  let orientation=ctx.side==="b"?"b":ctx.side==="w"?"w":game.turn();
  const start=game.fen();
  let store;
  try{store=globalThis.localStorage}catch{}
  const memory142=dialogueMemory(globalThis.academyLocalProfile,store);
  let played=null;
  try{if(ctx.played)played=new Chess(start).move(ctx.played);}catch{}
  const head=add(root,"div",null,"c14-head");
  add(head,"strong",ctx.title||"Ask your coach");
  add(head,"small","Stockfish 19 Lite · On device");
  const layout=add(root,"div",null,"c14-grid"),left=add(layout,"div"),right=add(layout,"div");
  const board=add(left,"div",null,"c14-board"),tools=add(left,"div",null,"c14-tools");
  const status=add(left,"small",null,"c14-status");
  status.setAttribute("role","status");
  const log=add(right,"div",null,"c14-log");log.setAttribute("role","log");
  const prompts=add(right,"div",null,"c14-tools");
  const form=add(right,"form",null,"c14-form");
  const input=add(form,"input");input.type="text";input.maxLength=200;input.autocomplete="off";
  input.placeholder="Try a move or ask why…";input.setAttribute("aria-label","Ask your chess coach");
  const submit=add(form,"button","Ask","primary");submit.type="submit";
  const shortcuts=add(right,"div",null,"c14-tools c14-follow");
  const privacy=add(right,"details",null,"c14-privacy");
  add(privacy,"summary","Coach memory on this device");
  add(privacy,"small","The coach remembers move choices for up to 12 positions for 30 days on this profile. Questions stay in this chat. If your browser already has a local language model, it can interpret unfamiliar phrasing. Stockfish checks the lines on this device. Scores are estimates.");
  button(add(privacy,"div",null,"c14-tools"),"Clear coach memory",()=>ask("Forget context"));
  let selected="",line=[],ply=0,lineFen=start,answer=null,focus=null;
  function go(index){
    if(!safe())return;
    running?.abort();running=null;generation++;
    game=new Chess(lineFen);
    ply=Math.max(0,Math.min(index,line.length));
    for(const san of line.slice(0,ply))game.move(san);
    selected="";draw();
  }
  button(tools,"Start",()=>{lineFen=start;line=[];go(0);});
  const back=button(tools,"‹ Back",()=>go(ply-1));
  const next=button(tools,"Next ›",()=>go(ply+1));
  button(tools,"Flip",()=>{orientation=other(orientation);draw();});
  function arrow(move){
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 800 800');
    svg.setAttribute('aria-hidden','true');svg.setAttribute('class','c14-arrow');
    const point=s=>{
      const x=(s.charCodeAt(0)-97)*100+50,y=(8-Number(s[1]))*100+50;
      return orientation==='w'?[x,y]:[800-x,800-y];
    };
    const [x,y]=point(move.from),[a,b]=point(move.to),d=Math.hypot(a-x,b-y);
    path.setAttribute('transform','translate('+x+' '+y+') rotate('+Math.atan2(b-y,a-x)*180/Math.PI+')');
    path.setAttribute('d','M18 -9 H'+(d-41)+' v-15 l41 24 -41 24 v-15 H18Z');
    path.setAttribute('fill','#0089bd');path.setAttribute('stroke','#003451');path.setAttribute('stroke-width','2');
    svg.append(path);board.append(svg);
  }
  function draw(){
    board.replaceChildren();
    const last=game.history({verbose:true}).at(-1);
    const marks=!selected && focus?.fen===game.fen()?focus.marks:[];
    const moves=selected?game.moves({square:selected,verbose:true}):[];
    const color=game.turn();
    back.disabled=ply===0;next.disabled=ply===line.length;
    status.textContent=game.isCheckmate()?"Checkmate":game.isDraw()?"Draw":side(color)+" to move"+(game.inCheck()?" · Check":"")+(line.length?" · "+ply+" / "+line.length:"")+" · Tap a move to compare";
    for(let i=0;i<64;i++){
      const j=orientation==="w"?i:63-i,s="abcdefgh"[j%8]+(8-(j>>3)),p=game.get(s);
      const targets=moves.filter(m=>m.to===s);
      const b=button(board,"",()=>{
        if(!safe()||game.isGameOver())return;
        if(targets.length){
          if(targets.length>1)ask("Promote", {type:"choose",choices:targets.map(m=>m.san)});
          else ask(targets[0].san,{type:"try",move:targets[0].lan});
          selected="";
        }else selected=p?.color===color && s!==selected?s:"";
        draw();
      },((j%8)+(j>>3))%2?"c14-d":"c14-l");
      b.setAttribute('data-square',s);
      b.setAttribute("aria-label",s+(p?" "+side(p.color)+" "+names[p.type]:""));
      if(p){
        const ix="kqrbnp".indexOf(p.type)+(p.color==="b"?6:0);
        if(window.academyPiece)b.append(window.academyPiece(ix));
        else b.textContent="♔♕♖♗♘♙♚♛♜♝♞♟"[ix];
      }
      if(i%8===0)add(b,"span",s[1],"c14-rank");
      if(i>55)add(b,"span",s[0],"c14-file");
      b.classList.toggle("c14-focus",marks.includes(s));
      b.classList.toggle("c14-target",targets.length>0);
      b.classList.toggle("selected",s===selected);
      b.classList.toggle("last",s===last?.from||s===last?.to);
      b.classList.toggle("c14-hl",s===selected||(!selected&&[last?.from,last?.to].includes(s)));
    }
    if(marks.length)status.textContent+=" · Focus on "+marks.join(", ");
    if(!selected && ply<line.length){
      const forthcoming=new Chess(game.fen()).move(line[ply]);
      arrow(forthcoming);
      status.textContent+=' · Arrow: '+forthcoming.san;
    }
  }
  function speak(text,b){
    if(!safe())return;
    const active=utter && b.textContent==="Stop";
    stopSpeech();
    if(active){b.textContent="Listen";return;}
    const u=new SpeechSynthesisUtterance(spoken(text));
    // Restrict spoken move explanations to a locally installed voice.
    const voices=window.speechSynthesis.getVoices();
    const voice=voices.find(v=>v.localService && /^en/i.test(v.lang));
    if(!voice){b.textContent="No local English voice";return;}
    u.lang=voice.lang;u.voice=voice;
    u.onend=u.onerror=()=>{if(utter===u)utter=null;b.textContent="Listen";};
    utter=u;b.textContent="Stop";window.speechSynthesis.speak(u);
  }
  function message(q,text,choices=[],choiceFen){
    if(!safe())return;
    if(q)add(log,"div",q,"c14-user");
    answer=add(log,"div",null,"c14-answer");
    add(answer,"div",text);
    const actions=add(answer,"div",null,"c14-tools");
    for(const move of choices)button(actions,move,()=>{
      if(choiceFen&&game.fen()!==choiceFen)return message("","The position has changed. Ask about castling again.");
      ask(move);
    });
    if(window.speechSynthesis && window.SpeechSynthesisUtterance){
      const listen=button(actions,"Listen",()=>speak(text,listen));
    }
    while(log.children.length>11)log.firstElementChild.remove();
    log.scrollTop=log.scrollHeight;
    return answer;
  }
  function displayLine(parent,fen,r,label,reason,score=scoreText(r,new Chess(fen).turn())){
    const {san}=describe(fen,r.pv);
    const group=add(parent,"div",null,"c14-line");
    add(group,"strong",label+" · "+score);
    const controls=add(group,"div",null,"c14-tools");
    const jump=i=>{
      if(!safe())return;
      const board=new Chess(fen),ref=memory142.read(board);
      const choice=ref?.moves.indexOf(r.pv[0])??-1;
      if(choice>=0)memory142.keep(board,ref.moves,choice);
      lineFen=fen;line=san;go(i);
    };
    button(controls,"↶",()=>jump(0)).setAttribute("aria-label","Show position before line");
    san.forEach((m,i)=>button(controls,m,()=>jump(i+1)));
    if(onStudy)button(group,"Save to Study",()=>{if(safe())onStudy({title:side(new Chess(fen).turn())+" · "+san[0],fen,line:san,note:reason});});
  }
  function followups(fen,comparison){
    shortcuts.replaceChildren();
    const follow=label=>button(shortcuts,label,()=>{
      if(!safe())return;
      if(game.fen()!==fen){lineFen=fen;line=[];go(0)}
      ask(label);
    });
    if(comparison){follow("Why the first?");follow("Why the second?")}
    follow("Their reply?");follow("Simpler");
  }
  const cache=new Map();
  async function ask(q,override){
    if(!safe()||!q)return;
    running?.abort();stopSpeech();
    const id=++generation;
    const fen=game.fen(),color=game.turn();
    if(focus){focus=null;draw();}
    const context=memory142.read(game);
    let intent=override||question(game,q,context,start===fen?played:null);
    status.textContent=side(color)+" to move";
    const controller=new AbortController();
    const check=()=>id===generation && safe() && !controller.signal.aborted;
    running=controller;
    if(intent.type==="help"&&!override&&globalThis.LanguageModel?.availability){
      status.textContent="Checking this position with the local language model…";
      const interpreted=await localInterpret(game,q,context,controller.signal);
      if(!check())return;
      if(interpreted)intent=interpreted;
      status.textContent=side(color)+" to move";
    }
    const type=intent.type;
    if(type==="forget"){
      memory142.forget();lastTry=null;cache.clear();log.replaceChildren();
      shortcuts.replaceChildren();lineFen=start;line=[];go(0);
      return message("","Cleared the saved move choices on this profile and the current conversation. Your reviewed games are unchanged.");
    }
    if(type==="clarify")return message(q,intent.text);
    if(type==="next" && ply<line.length){
      const nextMove=line[ply],nextFen=game.fen();
      go(ply+1);
      return message(q,describe(nextFen,[nextMove]).reason+" The board now shows this move.");
    }
    if(type==="personal"||type==="openings"){
      shortcuts.replaceChildren();
      const saved=memory(),opening=type==="openings";
      const daily=opening?null:coachDailyPlan({records:saved.games,cards:saved.cards,rating:options.rating});
      const repertoire=opening?openingCoachPlan(saved.games):null;
      const plan=repertoire?repertoire.text:daily.text;
      const parent=message(q,plan);
      if(parent&&options.onPractice){
        const label=repertoire?"Practice "+repertoire.title+" as "+side(repertoire.side):"Open weekly coaching";
        const group=add(parent,"div",null,"c14-tools");
        if(daily?.lesson)button(group,"Train this focus",()=>{if(safe())options.onPractice(daily.lesson,daily.recall);});
        if(daily?.pending&&options.onMistakes)button(group,"Open my review positions",()=>{if(safe())options.onMistakes();});
        if(repertoire?.reply&&options.onOpeningPosition)button(group,"Analyze after "+repertoire.reply.san,()=>{
          if(safe())options.onOpeningPosition({fen:repertoire.reply.fen,title:repertoire.title+" · after "+repertoire.reply.san});
        });
        const sparring=openingSparringContext(repertoire);
        if(sparring&&options.onOpeningSpar)button(group,"Spar after "+sparring.san,()=>{
          if(safe())options.onOpeningSpar(sparring);
        });
        button(group,label,()=>{
          if(safe())options.onPractice(repertoire?.lesson??null);
        });
        log.scrollTop=log.scrollHeight;
      }
      return parent;
    }
    if(type==="help")return message(q,"I’m not sure which chess idea you mean. Ask me about a threat or a square, compare two legal moves, or tap a move on the board.");
    if(type==="choose")return message(q,intent.text||"Which move should we compare?",intent.choices,intent.text?fen:null);
    if(type==="illegal")return message(q,intent.text||"I can't match that to a legal move for "+side(color)+". Tap a piece to see its legal moves.");
    if(game.isGameOver())return message(q,game.isCheckmate()?"Checkmate. "+side(other(color))+" wins.":"The position is drawn.");
    const comparison=lastTry?.fen===fen?lastTry.move:null;
    const follow=!override && type==="played" && comparison && !/my move|i play/i.test(q);
    if(type==="played" && !follow && (!played || start!==fen)){
      if(played && start!==fen)return message(q,"Press Start to return to the original move, then choose Explain "+played.san+".");
      return message(q,"Which move did you play? Enter it in chess notation or tap the two squares.");
    }
    const candidate=follow?comparison:type==="played"?played.lan:intent.move;
    const search=async (move,position=fen)=>{
      const key=position+"|"+(move||"");
      if(cache.has(key))return cache.get(key);
      const r=await analyze(position,{move,signal:controller.signal});
      if(!check())throw Error();
      if(cache.size>=30)cache.delete(cache.keys().next().value);
      cache.set(key,r);return r;
    };
    status.textContent="Checking this position with Stockfish…";
    try{
      if(type==="line"){
        const after=new Chess(fen),entered=intent.moves.map(m=>after.move(m).san);
        const result=await search(null,after.fen());
        if(!check())return;
        const combined=[...intent.moves,...result.pv];
        const branch=describe(fen,combined),continuation=describe(after.fen(),result.pv);
        const text="After "+entered.join(" ")+", "+(after.isCheckmate()?"that’s checkmate.":after.isDraw()?"the position is drawn.":
          side(after.turn())+" can play "+continuation.san[0]+". "+continuation.reason);
        const parent=message(q,text);
        displayLine(parent,fen,{...result,pv:combined},"Your sequence",text,scoreText(result,after.turn()));
        const prior=context?.moves.indexOf(intent.moves[0])??-1;
        memory142.keep(game,prior>=0?context.moves:[intent.moves[0]],Math.max(prior,0));
        followups(fen,prior>=0&&context.moves.length===2);
        lineFen=fen;line=branch.san;go(0);
        log.scrollTop=Math.max(0,log.scrollHeight-parent.offsetHeight-12);
        return;
      }
      if(type==="compare"){
        const results=[];
        for(const move of intent.moves){
          results.push(await search(move));
          if(!check())return;
        }
        const {text,marks,chosen}=contrast(fen,results,intent);
        const parent=message(q,text);
        const choices=results.map((result,i)=>{
          const desc=describe(fen,result.pv),label=(i+1)+" · "+desc.san[0];
          if(i===chosen||intent.detail==="both")
            displayLine(parent,fen,result,label,desc.reason);
          return desc.san;
        });
        const selected=choices[chosen];
        add(parent,"small","Depth "+Math.min(...results.map(r=>r.depth))+" · Tap a move to see its board");
        focus={fen,marks};lastTry={fen,move:intent.moves[chosen]};
        memory142.keep(game,intent.moves,chosen);
        followups(fen,results.length===2);
        lineFen=fen;line=selected;go(0);
        log.scrollTop=Math.max(0,log.scrollHeight-parent.offsetHeight-12);
        return;
      }
      const best=await search();
      if(!check())return;
      const trial=candidate && candidate!==best.pv[0]?await search(candidate):best;
      if(!check())return;
      const original=describe(fen,best.pv),alternative=describe(fen,trial.pv);
      const startBoard=new Chess(fen);
      const idea=type==="plan"?strategy(startBoard,intent,best.pv):null;
      if(idea)focus={fen,marks:idea.marks};
      const bestNote=[original.reason,lineInsight(startBoard,best.pv)].filter(Boolean).join(" ");
      const trialNote=trial!==best?[alternative.reason,lineInsight(startBoard,trial.pv)].filter(Boolean).join(" "):null;
      const text=[
        intent.guide,
        idea?.text,
        type==="threats" && attacks(startBoard),
        candidate && verdict(best,trial),
        trialNote && "After your move, "+trialNote,
        "Stockfish’s top line begins with "+original.san[0]+". "+bestNote
      ].filter(Boolean).join("\n\n");
      const parent=message(q,text);
      if(candidate)lastTry={fen,move:candidate};
      const choices=trial===best?[best.pv[0]]:[trial.pv[0],best.pv[0]];
      memory142.keep(game,choices);
      followups(fen,choices.length===2);
      if(trial!==best)displayLine(parent,fen,trial,"Your line",trialNote);
      displayLine(parent,fen,best,"Top line",[idea?.text,bestNote].filter(Boolean).join("\n\n"));
      add(parent,"small","Depth "+best.depth+" · Tap any move to explore it");
      // Keep the question's position in place until the player chooses a ply.
      lineFen=fen;line=trial===best?original.san:alternative.san;go(0);
      log.scrollTop=Math.max(0,log.scrollHeight-parent.offsetHeight-12);
    }catch{
      if(check()){
        const facts=type==="threats"?attacks(new Chess(fen))+" ":type==="plan"?strategy(new Chess(fen),intent).text+" ":"";
        message(q,(intent.guide?intent.guide+" ":"")+facts+"Stockfish could not verify a line. Reconnect and try again.");
        status.textContent="Analysis unavailable";
      }
    }finally{if(id===generation)running=null;}
  }
  form.onsubmit=e=>{e.preventDefault();const q=input.value.trim();input.value="";ask(q);};
  button(prompts,"Best line",()=>ask("Best line"));
  if(played)button(prompts,"Original move · "+played.san,()=>{
    lineFen=start;line=[];go(0);ask("Explain "+played.san,{type:"played"});
  });
  for(const [label,prompt] of [["Threats","What is under attack?"],["Plan","What’s the plan?"],["Pawn structure","Read my pawn structure"],["King safety","Check my king safety"],["Piece activity","How can I improve piece activity?"],["My focus","What should I practice?"],["Openings","Which opening suits me?"]])
    button(prompts,label,()=>ask(prompt));
  button(prompts,"Try Bc4 vs Bb5",()=>{
    if(!safe())return;
    const example=new Chess();
    for(const move of ["e4","e5","Nf3","Nc6"])example.move(move);
    lineFen=example.fen();line=[];go(0);
    ask("Compare Bc4 with Bb5 after 1.e4 e5 2.Nf3 Nc6",{type:"compare",moves:["f1c4","f1b5"],detail:"both"});
  });
  draw();
  message("",played?"You played "+played.san+". Compare it with another move or ask about the position.":"Choose a move on the board or ask for a plan. I can walk you through the replies, one move at a time.");
  const previous=memory142.read(game);
  if(previous?.moves.length){
    const options=previous.moves.map(move=>new Chess(start).move(move).san);
    message("","Last time on this board we looked at "+options.join(" and ")+". Ask for a recap to check the lines again.");
    followups(start,options.length===2);
  }
  return cleanup;
}
