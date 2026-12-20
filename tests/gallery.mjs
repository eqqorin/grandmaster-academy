import {readFileSync} from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import {Chess} from "../assets/chess.mjs";
const html=readFileSync("index.html","utf8");
assert(!/royalMembers|royalSigned/.test(html));
assert(html.includes('data-page="watch"') && html.includes('data-go="watch"') && !html.includes('data-page="streams"'));
const elements={}, hooks={}, docHooks={}, calls=[];
function make(tag){
  return {tag,children:[],dataset:{},classList:{contains:()=>true,toggle(){},add(){}},
    setAttributeNS(ns,k,v){this[k]=v},setAttribute(k,v){this[k]=v},replaceChildren(...list){this.children=list},
    append(...list){this.children.push(...list)},contains:()=>false,focus(){},
    parentElement:{classList:{toggle(){}}}};
}
function el(id){
  assert(html.includes('id="'+id+'"'),id);
  return elements[id]??=make("div");
}
let signed=false,authorized=false,finished=false;
const game={whiteRegion:"US",key:"abc",white:"Alpha",black:"Bravo",ply:2,moves:["e2e4","e7e5"],seconds:180,inc:2,rated:true,whiteMs:160000,blackMs:130000};
const stats={regions:{US:1},online:4,members:2,profiles:6,accounts:9,playing:1,waiting:0,newAccounts:2,saved:5,synced:3,
 results:{total:3,rated:2,today:1,draws:1,mates:1,timeouts:1}};
const doc={getElementById:el,createElement:make,createElementNS:(ns,t)=>make(t),addEventListener:(n,f)=>docHooks[n]=f};
const ctx={window:{addEventListener:(n,f)=>hooks[n]=f},document:doc,Chess,AbortController,performance,
  setTimeout(){},clearTimeout(){},setInterval(){},clearInterval(){},access:async()=>"test",signedIn:()=>signed,
  project:"https://example.invalid",publishable:"fixture",
  fetch:async(url,opts)=>{
    calls.push(url);
    if(url.endsWith("academy_region"))return Response.json({code:JSON.parse(opts.body).selection??"US"});
    if(url.endsWith("sprint_flags")){assert(authorized);return Response.json([]);}
    if(url.endsWith("academy_admin_summary")){
      assert.equal(opts.headers.Authorization,"Bearer test");
      return Response.json(authorized?stats:null);
    }
    assert(url.endsWith("academy_watch"));
    assert.equal(opts.headers.Authorization,"Bearer test");
    const {board_key}=JSON.parse(opts.body);
    return Response.json({count:finished?0:1,games:finished?[]:[{...game,moves:board_key?game.moves:null}]});
  }};
vm.runInNewContext(readFileSync("gallery.js","utf8").replace(/^(import|export) .*$/gm,""),ctx);
const flush=()=>new Promise(resolve=>setImmediate(resolve));
hooks.visit({detail:"watch"});await flush();
assert.equal(el("watchList").children.length,1);
el("watchList").children[0].onclick();await flush();
assert.equal(el("watchBoard").children.length,64);
assert.equal(el("watchMatch").hidden,false);
assert.equal(el("watchHistory").textContent,"1. e4 e5");
assert.equal(el("watchBottom").children[1].children[0].href,"assets/flags80.svg#US");
assert.equal(el("watchBottom").children[2],"Alpha");
assert(el("watchBoard").children.every(s=>s.tag==="div"&&!s.onclick));
el("watchFlip").onclick();
assert.equal(el("watchBottom").children.join(""),"Black · Bravo");
finished=true;
await el("watchRefresh").onclick();
assert.equal(el("watchMatch").hidden,true);
hooks.visit({detail:"account"});await flush();
assert(el("adminPanel").hidden);
assert(!calls.some(x=>x.endsWith("admin_summary")));
signed=true;hooks.identityChanged();await flush();
assert(el("adminPanel").hidden);
assert.equal(el("playerRegion").value,"US");
el("playerRegion").value="CA";
await el("saveRegion").onclick();
assert.equal(el("playerRegion").value,"CA");
el("playerRegion").value="";
await el("saveRegion").onclick();
assert.equal(el("playerRegion").value,"");
assert.equal(ctx.window.academyFlag("US")["aria-label"],"United States");
assert.equal(ctx.window.academyFlag("ZZ"),"");
authorized=true;hooks.identityChanged();await flush();
assert(!el("adminPanel").hidden);
assert.equal(el("adminStats").children.length,11);
signed=false;hooks.identityChanged();await flush();
assert(el("adminPanel").hidden && !el("adminStats").children.length);
console.log("PASS gallery list, board, SAN, flip, completed match, guest, member, admin and logout");
