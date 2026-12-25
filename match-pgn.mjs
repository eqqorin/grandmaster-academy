import {Chess} from "./assets/chess.mjs";

const results = new Set(["1-0","0-1","1/2-1/2","*"]);
const node = (fen,parent=null,move=null) => ({fen,parent,move,children:[],notes:[],before:[]});
function append(parent,board,input) {
  const [,,,,,number] = parent.fen.split(" ");
  const move = board.move(input,{strict:true});
  const child = node(board.fen(),parent,move);
  child.label = number + (move.color==="w" ? ". " : "... ") + move.san;
  parent.children.push(child);
  return child;
}

export function parsePGN(source) {
  if (!source.trim() || source.length>250000) throw Error("Enter one PGN up to 250,000 characters.");
  const tags = new Map();
  const tokens = /\s+|\[(\w+)\s+"((?:\\.|[^"\\])*)"\s*\]|\{[^}]*\}|;[^\r\n]*|^%[^\r\n]*|\d+\.(?:\.\.)?|\.\.\.|\$\d+|[!?]{1,2}|[()]|[^\s[\]{}();$!?]+/gmy;
  let root,current,board,result,count=0,offset=0;
  const stack=[],pending=[];
  function start(){
    if(tags.get("SetUp")==="1" && !tags.has("FEN")) throw Error("Missing FEN.");
    board = new Chess(tags.get("FEN"));
    root=current=node(board.fen());
  }
  while(offset<source.length){
    const match=tokens.exec(source);
    if(!match) throw Error("Malformed PGN at character "+(offset+1));
    offset=tokens.lastIndex;
    const [token,key,value]=match;
    if(!token.trim() || token.startsWith("%")) continue;
    if(key){
      if(root) throw Error("Import one game at a time.");
      tags.set(key,value.replace(/\\(["\\])/g,"$1"));
      continue;
    }
    if(!root) start();
    if(/^[{;]/.test(token)){
      const note=token.startsWith(";")?"{"+token.slice(1).replaceAll("}"," " )+"}":token;
      (stack.at(-1)?.base===current ? pending : current.notes).push(note);
      continue;
    }
    if(result) throw Error("Unexpected text after result.");
    if(/^(?:\d+\.|\.\.\.)/.test(token)) continue;
    if(token==="("){
      if(!current.parent || stack.length>=64 || current===stack.at(-1)?.base) throw Error("Invalid variation.");
      stack.push({resume:current,base:current.parent});
      current=current.parent;
      board=new Chess(current.fen);
    }else if(token===")"){
      const frame=stack.pop();
      if(!frame || current===frame.base) throw Error("Unexpected or empty variation.");
      current=frame.resume;
      board=new Chess(current.fen);
    }else if(results.has(token)){
      if(stack.length) throw Error("Result inside variation.");
      result=token;
    }else if(/^[!?$]/.test(token)){
      current.notes.push(token);
    }else{
      if(++count>4096) throw Error("Game exceeds 4096 moves including variations.");
      current=append(current,board,token.replace(/^0-0(-0)?/,s=>s.replaceAll("0","O")));
      current.before=pending.splice(0);
    }
  }
  if(stack.length) throw Error("Unclosed variation.");
  if(!root) start();
  if(result && tags.has("Result") && tags.get("Result")!==result) throw Error("Conflicting results.");
  result=result||tags.get("Result")||"*";
  if(!results.has(result)) throw Error("Invalid result.");
  tags.set("Result",result);
  return {root,tags,end:current};
}

export function playVariation(parent,input){
  const existing=parent.children.find(n=>n.move.san===input);
  return existing || append(parent,new Chess(parent.fen),input);
}

export function* sequence(first,alternatives=true){
  for(let n=first;n;n=n.children[0]){
    yield n;
    if(alternatives){
      for(const alt of n.parent.children.slice(1)){
        yield "(";
        yield* sequence(alt,false);
        yield ")";
      }
    }
    alternatives=true;
  }
}

export function generatePGN({tags,root}){
  const headers=new Map(Object.entries({Event:"?",Site:"?",Date:"????.??.??",Round:"?",White:"?",Black:"?",Result:"*"}));
  for(const [key,value] of tags) headers.set(key,value);
  if(headers.has("FEN")) headers.set("SetUp","1");
  const lines=Array.from(headers,([k,v])=>'['+k+' "'+v.replace(/["\\]/g,'\\$&')+'"]');
  const out=[...root.notes];
  for(const item of sequence(root.children[0])){
    if(typeof item==="string") out.push(item);
    else out.push(...item.before,item.label,...item.notes);
  }
  out.push(headers.get("Result"));
  return lines.join("\n")+"\n\n"+out.join(" ")+"\n";
}