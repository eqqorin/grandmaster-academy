// Run from repository root with a trusted copy of academy-public v3 rules.js as an absolute .mjs path.
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { Chess } from "../assets/chess.mjs";
if (!process.argv[2]) throw Error("Pass the local rules module path");
const {command}=await import(process.argv[2]);
const source=readFileSync("online.js","utf8");
function section(start,end){
  const i=source.indexOf(start),j=source.indexOf(end,i);
  assert(i>=0&&j>i);
  return source.slice(i,j);
}
const id="12345678-aaaa-bbbb-cccc-123456789012";
function client(){
  const fields={};
  let socket,delay;
  class Socket {
    constructor(){socket=this;this.readyState=1;}
    send(){}
    close(){this.readyState=3;this.onclose?.();}
    hint(v){this.onmessage({data:JSON.stringify({topic:"realtime:academy:"+id,event:"broadcast",payload:{event:"changed",payload:{v}}})});}
  }
  const ctx={Chess,performance,Event,WebSocket:Socket,project:"https://example.invalid",publishable:"fixture",
    window:{dispatchEvent(){}},location:{origin:"https://example.invalid",pathname:"/"},
    setTimeout(fn,ms){delay=ms},clearTimeout(){},clearInterval(){},setInterval(){},
    el(k){return fields[k]??={replaceChildren(){},scrollIntoView(){}}},status(){},button(){},tick(){},paint(){},stopPractice(){},practice:false,review(){},download(){}};
  vm.runInNewContext(section("const sideName","function guestKey")+section("function disconnect","async function run")+section("function showGame","function review()")+
    "\nvisible=true;this.render=x=>showGame(x,0);this.fen=()=>board.fen();this.exportPgn=pgn;",ctx);
  return {ctx,fields,socket:()=>socket,delay:()=>delay};
}
const white=client(),black=client();
let state;
function reset(){
  state={id,version:1,waiting:false,moves:[],white:"Alpha",black:"Bravo",seconds:180,inc:2,rated:true,kind:"queue"};
}
reset();
const view=side=>({...structuredClone(state),side});
const rpc=async(actor,op,args)=>{
  if(op==="read")return view(actor);
  if(op!=="move")return args;
  assert.equal(args.version,state.version);
  state.moves.push(args.move);
  state.version++;
  if(args.outcome) Object.assign(state,{result:args.outcome,reason:args.reason,delta:-16});
  return view(actor);
};
const move=(side,m,version=state.version)=>command(Chess,rpc,side,{id,version,op:"move",move:m});
white.ctx.render({...view("w"),waiting:true,kind:"friend"});
assert.equal(white.fields.shareUrl.value,"https://example.invalid/?play=guest#play="+id);
white.ctx.render({...view("w"),version:2});
state.version=2;
black.ctx.render(view("b"));
await assert.rejects(move("b","e7e5"),/turn/);
await assert.rejects(move("w","e2e5"),/Invalid/);
await assert.rejects(move("w","e2e4",1),/Stale/);
await assert.rejects(command(Chess,rpc,"g:fixture",{op:"queue",rated:true}),/Sign in/);
for(const [seconds,inc] of [[60,0],[180,2],[300,0],[600,0],[900,10],[1800,0]]){
  const args=await command(Chess,rpc,"w",{op:"friend",seconds,inc,rated:true});
  assert.equal(args.rated,false);
}
white.ctx.render(await move("w","f2f3"));
black.socket().hint(state.version);
assert.equal(black.delay(),100);
black.ctx.render(view("b"));
assert.equal(black.ctx.fen(),white.ctx.fen());
const old=white.socket();
old.close();
assert.equal(white.delay(),1500);
black.ctx.render(await move("b","e7e5"));
assert.notEqual(white.ctx.fen(),black.ctx.fen());
white.ctx.render(view("w"));
assert.notEqual(white.socket(),old);
assert.equal(white.ctx.fen(),black.ctx.fen());
white.ctx.render(await move("w","g2g4"));
black.ctx.render(await move("b","d8h4"));
white.ctx.render(view("w"));
assert.equal(white.ctx.fen(),black.ctx.fen());
assert.equal(white.fields.gameStatus.textContent,"Checkmate · 0-1 · -16 Elo");
assert.equal(black.fields.gameStatus.textContent,"Checkmate · 0-1 · +16 Elo");
const replay=new Chess();
replay.loadPgn(white.ctx.exportPgn());
assert(replay.isCheckmate());
console.log("PASS invite, six clocks, turn and version checks, socket recovery, two boards, mate, Elo display and PGN");
reset();
for(const m of ["g1f3","g8f6","f3g1","f6g8","g1f3","g8f6","f3g1","f6g8"])
  await move(state.moves.length%2?"b":"w",m);
assert.equal(state.result,"1/2-1/2");
assert.equal(state.reason,"Threefold repetition");
console.log("PASS repetition draw");
