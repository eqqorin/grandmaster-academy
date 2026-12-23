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
test("redirect drops provider query data and never accepts a result from the URL",()=>{
  let clean;
  const window={};
  runInNewContext(read("return131.js"),{window,URLSearchParams,
    location:{search:"?verify=adult&verificationSessionId=test&status=Approved",pathname:"/"},
    history:{replaceState(_a,_b,url){clean=url;}}});
  assert.equal(clean,"/?account=1");
  assert.deepEqual(window,{academyCheckReturn131:true});
});
test("ID panel stays closed without configuration, checks consent, ignores malicious redirects and stale grants",async()=>{
  const el=elements(), calls=[], redirects=[];
  const box=el("adult131"),start=el("idStart131"),enroll=el("idEnroll131"),state=el("idState131");
  let config=false,url="https://example.invalid/session/none",grant={status:"none",verified:false};
  const context={document:{getElementById:el,querySelectorAll:()=>[],hidden:true},window:{addEventListener(){}},
    location:{assign:v=>redirects.push(v)},AbortSignal,access:async()=>"test",project:"local",publishable:"test",
    signedIn:()=>true,rpc:async()=>grant,
    fetch:async(_,init)=>{
      const action=JSON.parse(init.body);
      assert.deepEqual(Object.keys(action),["action"]);
      calls.push(action.action);
      return Response.json(action.action==="status"?{configured:config}:{url});
    }};
  runInNewContext(read("adult131.js").replace(/^import .*;$/gm,""),context);
  box.open=true;
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  box.ontoggle();await settle();
  assert.ok(enroll.hidden);assert.match(state.textContent,/locked/);
  config=true;
  box.ontoggle();await settle();
  assert.ok(!enroll.hidden);
  await start.onclick();
  assert.ok(!calls.includes("start"));
  el("idConsent131").checked=true;
  await start.onclick();
  assert.equal(redirects.length,0);
  url="https://verify.didit.me/session/hosted_session";
  box.ontoggle();await settle();
  el("idConsent131").checked=true;
  await start.onclick();
  assert.deepEqual(redirects,[url]);
  grant={status:"verified",verified:true,expires:"2000-01-01"};
  box.ontoggle();await settle();
  assert.doesNotMatch(state.textContent,/ID verified/);
  grant.expires="2099-01-01";
  box.ontoggle();await settle();
  assert.match(state.textContent,/ID verified/);
});
