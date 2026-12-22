// A variation is another child of the position *before* the annotated move.
// Keep FEN and parent links out of the stored nodes. Recompute them on traversal.
import {Chess} from './assets/chess.mjs';
export const initial=new Chess().fen();
const mark=/^[GRYB][a-h][1-8](?:[a-h][1-8])?$/;
const clean=(str,n)=>typeof str==='string'?str.slice(0,n):'';
const newNode=()=>({kids:[]});
export function legal(chess,move){
  if(typeof move!=='string'||move.length>15)return null;
  const u=move.match(/^([a-h][1-8])([a-h][1-8])([qrbn])?$/);
  try {return chess.move(u?{from:u[1],to:u[2],promotion:u[3]}:move)}catch{return null}
}
export function append(parent,san){
  const found=parent.kids.find(x=>x.san===san);
  if(found)return found;
  const child={san,kids:[]}; parent.kids.push(child); return child;
}
export function chapter(title,fen=initial,moves=[]){
  const g=new Chess(fen||initial);
  const c={title:clean(title,120)||'Untitled chapter',fen:g.fen(),root:newNode()};
  let node=c.root;
  for(const move of moves){
    const m=legal(g,move);
    if(!m)throw Error('Check the move at ply '+(g.history().length+1)+'.');
    node=append(node,m.san);
  }
  return c;
}
export function normalizeChapter(source){
  if(!source||typeof source!=='object')throw Error('Invalid chapter.');
  const c=chapter(source.title,source.fen,source.root?[]:source.moves||[]);
  if(!source.root){if(source.note)c.root.note=clean(source.note,4000);return c}
  const stack=[[source.root,c.root]], seen=new Set();
  while(stack.length){
    const [old,node]=stack.pop();
    if(!old||seen.has(old)||!Array.isArray(old.kids)||seen.size>20000)throw Error('Invalid or oversized move tree.');
    seen.add(old);
    if(old.note)node.note=clean(old.note,4000);
    if(old.question)node.question=clean(old.question,300);
    if(old.nag&&/^\$\d{1,3}$/.test(old.nag))node.nag=old.nag;
    if(Array.isArray(old.marks))node.marks=[...new Set(old.marks.filter(m=>typeof m==='string'&&mark.test(m)))].slice(0,128);
    const sans=new Set();
    for(const child of old.kids){
      if(!child||typeof child.san!=='string'||child.san.length>15||!/^[a-h1-8KQRBNx=O+#-]+$/.test(child.san)||sans.has(child.san))throw Error('Invalid saved move.');
      sans.add(child.san);
      const k={san:child.san,kids:[]};node.kids.push(k);stack.push([child,k]);
    }
  }
  return c;
}
export const symbols=['','!','?','!!','??','!?','?!'];
function comment(node,text){
  const marks=[];
  text=text.replace(/\[%c(?:al|sl)\s+([^\]]+)\]/g,(_,list)=>{
    for(const m of list.split(','))if(mark.test(m.trim()))marks.push(m.trim());
    return '';
  }).replace(/\[%quiz\s+([^\]]+)\]/g,(_,s)=>{node.question=s.trim().slice(0,300);return ''}).trim();
  if(marks.length)node.marks=[...new Set([...(node.marks||[]),...marks])].slice(0,128);
  if(text)node.note=[node.note,text].filter(Boolean).join(' ').slice(0,4000);
}
export function parsePGN(raw){
  if(typeof raw!=='string'||raw.length>500000)throw Error('Import up to 500,000 characters at a time.');
  const tokens=/\s+|\[(\w+)\s+"((?:[^"\\]|\\.)*)"\s*\]|\{([^{}]*)\}|;([^\r\n]*)|\d+\.{1,3}|\.{3}|\$\d+|[()]|[^\s\[\]{}();$]+/gy;
  const chapters=[], stack=[];
  let tags=Object.create(null), c, g, node, parent, before, count=0,offset=0;
  function start(){
    const players=[tags.White,tags.Black].filter(x=>x&&x!=='?').join(' vs ');
    c=chapter(tags.Chapter||players||tags.Event||'Game '+(chapters.length+1),tags.FEN);
    chapters.push(c);node=c.root;g=new Chess(c.fen);parent=before=null;
  }
  function finish(){
    if(stack.length)throw Error('A variation is missing its closing parenthesis.');
    if(!c&&tags.FEN)start();
    c=g=node=null;tags=Object.create(null);
  }
  while(offset<raw.length){
    tokens.lastIndex=offset;
    const t=tokens.exec(raw);
    if(!t)throw Error('Check the PGN near character '+(offset+1)+'.');
    offset=tokens.lastIndex;
    const token=t[0];
    if(t[1]){
      if(c)finish();
      tags[t[1]]=t[2].replace(/\\(["\\])/g,'$1');
      continue;
    }
    if(/^\s|^\d+\.|^\.{3}/.test(token))continue;
    if(/^(?:1-0|0-1|1\/2-1\/2|\*)$/.test(token)){finish();continue}
    if(!c)start();
    if(t[3]!==undefined||t[4]!==undefined){comment(node,t[3]??t[4]);continue}
    if(token==='('){
      if(!parent)throw Error('A variation must follow a move.');
      stack.push({g,node,parent,before});g=new Chess(before);node=parent;parent=before=null;continue;
    }
    if(token===')'){
      if(!stack.length||!parent)throw Error('Unexpected end of variation.');
      ({g,node,parent,before}=stack.pop());continue;
    }
    if(/^\$\d{1,3}$/.test(token)){node.nag=token;continue}
    if(++count>20000)throw Error('Split large imports into smaller studies.');
    const glyph=token.match(/[?!]{1,2}$/)?.[0];
    const san=glyph?token.slice(0,-glyph.length):token;
    before=g.fen();
    const move=legal(g,san);
    if(!move)throw Error('Illegal move “'+token.slice(0,18)+'” in chapter '+chapters.length+'. Nothing imported.');
    parent=node;node=append(parent,move.san);
    if(glyph)node.nag='$'+symbols.indexOf(glyph);
  }
  finish();
  if(!chapters.length)throw Error('Paste a game with moves or a FEN tag.');
  return chapters;
}
function formatComment(node){
  const marks=node.marks||[];
  const a=marks.filter(x=>x.length===5),s=marks.filter(x=>x.length===3);
  const cleanText=t=>t.replace(/[{}]/g,'').replace(/\[%/g,'( %');
  const parts=[node.note&&cleanText(node.note),node.question&&'[%quiz '+cleanText(node.question).replace(/\]/g,')')+']',
    a.length&&'[%cal '+a.join(',')+']',s.length&&'[%csl '+s.join(',')+']'].filter(Boolean);
  return parts.length?'{'+parts.join(' ')+'}':'';
}
export function moveNumber(fen,ply){
  const side=fen.split(' '),idx=2*Number(side[5])+(side[1]==='b'?1:0)+ply;
  return Math.floor(idx/2)+(idx%2?'...':'.');
}
export function exportPGN(book){
  return book.chapters.map(c=>{
    const esc=s=>String(s||'Study').replace(/[\\"]/g,'\\$&').replace(/[\r\n]/g,' ');
    const tags=['[Event "'+esc(book.title)+'"]','[Site "Grandmaster Academy"]','[Date "????.??.??"]','[Round "-"]','[White "?"]','[Black "?"]','[Result "*"]','[Chapter "'+esc(c.title)+'"]'];
    if(c.fen!==initial||!c.root.kids.length)tags.push('[SetUp "1"]','[FEN "'+c.fen+'"]');
    const out=[formatComment(c.root)],stack=[{parent:c.root,ply:0}];
    while(stack.length){
      const task=stack.pop();
      if(typeof task==='string'){out.push(task);continue}
      const {parent,ply,k=0}=task;
      const n=parent.kids[k];if(!n)continue;
      out.push(moveNumber(c.fen,ply),n.san,n.nag,formatComment(n));
      stack.push({parent:n,ply:ply+1});
      if(k===0)for(let i=parent.kids.length-1;i>0;i--)stack.push(')',{parent,ply,k:i},'(');
    }
    return tags.join('\n')+'\n\n'+out.filter(Boolean).join(' ')+' *';
  }).join('\n\n');
}
