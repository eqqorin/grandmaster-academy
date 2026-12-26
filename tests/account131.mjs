import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import assert from "node:assert/strict";
import test from "node:test";
import {ageScreen} from "../age131.js";

const read=f=>readFileSync(new URL("../"+f,import.meta.url),"utf8");
function elements(){
  const all=new Map();
  const el=id=>{
    if(!all.has(id))all.set(id,{value:"",hidden:false,textContent:"",checked:false,
      classList:{toggle(k,on){this[k]=on;},remove(k){this[k]=false;}},focus(){this.focused=true;},click(){this.onclick?.();},
      reportValidity:()=>true,querySelector:code=>el(id+code)});
    return all.get(id);
  };
  return el;
}
const event={preventDefault(){}};
test("neutral answer, local age boundary, no numeric age persisted, Google returns through the same gate",()=>{
  for(const answer of ["12","0","13","17","18","125","126","abc","-1","1.2",""]){
    const stored={}, el=elements();
    globalThis.sessionStorage={getItem:k=>stored[k],setItem:(k,v)=>{stored[k]=v;}};
    const screen=ageScreen(el);
    let resumed=false;
    el("google").onclick=()=>{resumed=true;};
    assert.equal(screen.permit("google"),false);
    el("years131").value=answer;
    el("ageGate131").onsubmit(event);
    assert.equal(el("years131").value,"");
    const expected=["13","17","18","125"].includes(answer);
    assert.equal(el("credentials").classList.ageOnly131,!expected);
    assert.equal(resumed,expected);
    assert.equal(screen.permit(),expected);
    assert.deepEqual(Object.values(stored),["0","12"].includes(answer)?["1"]:[]);
    screen.reset();
    assert.equal(el("years131").value,"");
    assert.equal(screen.permit(),false);
    if(answer==="12")assert.equal(ageScreen(el).permit(),false);
  }
  delete globalThis.sessionStorage;
});
test("new profile requires explicit eligibility, existing profile remains accessible",async()=>{
  const el=elements(), form=el("profile81");
  form.elements={skill:{value:"800"},age13:{checked:false}};
  el("name81").value="ExamplePlayer";
  const modal=el("welcome81");
  modal.showModal=()=>modal.open=true;
  modal.close=()=>modal.open=false;
  const src=read("members81.js").split("// Parse only trusted")[0].replaceAll("export ","");
  modal.remove=()=>modal.removed=true;
  const verify=runInNewContext(src+"\nverifyProfile",{
    document:{getElementById:el,body:{append(node){assert.equal(node,modal);}}},
    fragment:async path=>{assert.equal(path,"setup220.html");return modal;},
    window:{dispatchEvent(){}},Event
  });
  await verify(async()=>({verified:true,handle:"Returning"}));
  assert.ok(!modal.open);
  const calls=[];
  const done=verify(async(url,args)=>{calls.push({url,args});return url.endsWith("membership")?{verified:true}:true;});
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(modal.open);
  await form.onsubmit(event);
  assert.equal(calls.length,1);
  form.elements.age13.checked=true;
  await form.onsubmit(event);
  await done;
  assert.equal(calls.length,2);
  assert.deepEqual({...calls[1].args},{player_name:"ExamplePlayer",starting_rating:800,age_13_plus:true});
  assert.equal(modal.open,false);
  assert.equal(modal.removed,true);
});
test("retired callbacks drop all provider data without opening a verification flow",()=>{
  for(const search of [
    "?verify=adult&verificationSessionId=synthetic&status=Approved",
    "?verify=adult&status=Declined&redirect=https%3A%2F%2Fexample.invalid",
    "?verify=adult&verify=other&code=ignored",
    "?status=Pending&verify=adult"
  ]){
    const changes=[],window={};
    runInNewContext(read("return131.js"),{window,URLSearchParams,
      location:{search,pathname:"/"},
      history:{replaceState(_a,_b,url){changes.push(url);}}});
    assert.deepEqual(changes,["/"]);
    assert.deepEqual(window,{});
  }
  for(const search of ["","?account=1","?code=synthetic","?verify=email","?join=1&next=gameReview"]){
    runInNewContext(read("return131.js"),{URLSearchParams,location:{search,pathname:"/"}});
  }
});
test("cached controls and public marks are removed without requests or redirects",()=>{
  const removed=[];
  const mock=key=>({querySelectorAll(selector){
    assert.equal(selector,"#adult131,.badge131");
    return [{remove:()=>removed.push(key)}];
  }});
  const retired=read("adult131.js");
  // No server helpers, URL access, timers or observers are provided.
  runInNewContext(retired,{document:mock('document'),academyViews:mock('detached')});
  assert.deepEqual(removed,['document','detached']);
  assert.doesNotMatch(retired,/verify-adult|didit|academy_id_|\bfetch\b|\.addEventListener\(|MutationObserver/i);
  assert.doesNotMatch(read("players.js"),/handle131|badge131|academy_id_/);
  assert.doesNotMatch(read("account.js"),/verify-adult|academyCheckReturn131|academy_id_/);
  assert.match(read("account.js"),/verifyLearningFactor/);
});

test("only plain settings reloads return Home",()=>{
  for(const [search,hash,type,reset] of [
    ["?go=settings","","reload",true],["?account=1","","reload",true],
    ["?account=1","","navigate",false],["?go=settings","","back_forward",false],
    ["?account=1","#play=example","reload",false],["?account=1&code=test","","reload",false],
    ["?go=online","","reload",false],["?play=friend","#play=example","reload",false]
  ]){
    const urls=[];
    runInNewContext(read("return131.js"),{URLSearchParams,location:{search,hash,pathname:"/"},
      performance:{getEntriesByType:()=>[{type}]},history:{replaceState:(_,title,url)=>urls.push(url)}});
    assert.deepEqual(urls,reset?["/"]:[]);
  }
});
