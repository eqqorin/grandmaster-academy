import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {Chess} from '../assets/chess.mjs';
const html=readFileSync('index.html','utf8'), fields={},hooks={};
function make(tag){
 return {tag,children:[],value:"",attrs:{},append(n){this.children.push(n)},focus(){},scrollIntoView(){},
 replaceChildren(){this.children=[]},setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]}};
}
function el(id){assert(html.includes('id="'+id+'"'),id);return fields[id]??=make('div')}
const flush=()=>new Promise(r=>setImmediate(r));
const row={opponent:"Bravo",white:false,reason:"Checkmate",result:"0-1",outcome:"W",
  date:"2026-12-19",moves:["f2f3","e7e5","g2g4","d8h4"],seconds:180,inc:2,change:16,rated:true};
let board,flipped,target,query;
const ctx={Chess,outcomeChart:()=>make("div"),showCard:(head,name)=>assert.equal(name,"Alpha"),document:{getElementById:el,createElement:make},flag:()=>"",
  CustomEvent,window:{dispatchEvent(){},addEventListener:(n,f)=>hooks[n]=f},page:p=>{target=p;hooks.visit({detail:p})},
  renderBoard:(root,b,last,f)=>{board=b;flipped=f},
  rpc:async(name,params)=>{
    assert.equal(name,"academy_players");query=params;
    return params.exact_name?{handle:"Alpha",rating:216,games:1,wins:1,draws:0,mates:1,losses:0,recent:[row]}:
      {players:[{handle:"Alpha",rating:216}]};
  }};
vm.runInNewContext(readFileSync("players.js","utf8").replace(/^import .*$/gm,""),ctx);
ctx.page("players");await flush();
el("playerQuery").value="Alp";
el("playerSearch").onsubmit({preventDefault(){}});await flush();
assert.equal(query.search_name,"Alp");
el("playerContent").children[0].children[0].onclick();await flush();
assert.equal(query.exact_name,"Alpha");
const find=(root,text)=>root.textContent===text?root:root.children.map(n=>find(n,text)).find(Boolean);
find(el("playerContent"),"Rated").onclick();await flush();
assert.equal(query.game_mode,"rated");
assert(find(el("playerContent"),"100.0%"));
find(el("playerContent"),"Replay").onclick();
assert.equal(board.fen(),new Chess().fen());assert(flipped);
el("archiveNext").onclick();assert.equal(board.turn(),"b");
el("archiveEnd").onclick();assert(board.isCheckmate());
el("flipArchive").onclick();assert(!flipped&&board.isCheckmate());
el("archivePrev").onclick();assert(!board.isCheckmate());
el("archiveMoves").children.at(-1).onclick();assert(board.isCheckmate());
el("closeArchive").onclick();assert(!el("playerContent").hidden);
find(el("playerContent"),"Replay").onclick();
el("archiveReview").onclick();
assert.equal(target,"gameReview");
const review=new Chess();review.loadPgn(el("reviewPGN").value);
assert(review.isCheckmate());assert.equal(review.getHeaders().Black,"Alpha");
ctx.window.openAcademyPlayer("Bravo");await flush();
assert.equal(query.exact_name,"Bravo");
console.log("PASS player navigation, filters, replay, orientation, move jump, PGN and linked profile");
