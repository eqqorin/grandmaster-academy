// Run with node tests/voice-client.mjs. No network, browser, mic or real timers.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
const source=await readFile(new URL("../voice96.js",import.meta.url),"utf8");
const script=source.replace('import {rpc} from "./gallery.js?v=123";',"")
  .replace("export function setupVoice()", "function setupVoice()")+"\nsetupVoice();";
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const locked={state:"unverified"};
const ready={state:"ready",call:"abc",caller:true};
const off={state:"off"};
const sdp="v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=candidate:fake";
function fixture(){
  const events={},nodes={},timers=new Map(),requests=[],microphones=[],peers=[];
  let serial=0;
  const listen=(event,fn)=>{events[event]=fn;};
  const element=()=>({
    children:[],textContent:"",classList:{toggle(){}},
    append(child){child.parentNode=this;this.children.push(child);},
    replaceChildren(){this.children.forEach(c=>c.parentNode=null);this.children=[];}
  });
  const document={
    hidden:false,body:{dataset:{}},addEventListener:listen,
    getElementById:id=>nodes[id]??=element(),createElement:element
  };
  class Peer{
    constructor(){
      this.iceGatheringState="complete";
      this.connectionState="new";
      peers.push(this);
    }
    addTrack(track){this.track=track;}
    async createOffer(){return {type:"offer",sdp};}
    async createAnswer(){return {type:"answer",sdp};}
    async setLocalDescription(desc){this.localDescription=desc;}
    async setRemoteDescription(desc){this.remoteDescription=desc;}
    close(){this.closed=true;}
  }
  const selectGame=runInNewContext(script,{
    document,window:{isSecureContext:true,RTCPeerConnection:Peer,addEventListener:listen},
    RTCPeerConnection:Peer,crypto:{randomUUID:()=>"tab"},
    MutationObserver:class{constructor(fn){events.focus=fn;}observe(){}},
    navigator:{mediaDevices:{getUserMedia:opts=>new Promise(resolve=>{
      assert.equal(opts.video,false);
      const track={enabled:true,stopped:false,stop(){this.stopped=true;}};
      const tracks=()=>[track];
      microphones.push({track,allow:()=>resolve({getTracks:tracks,getAudioTracks:tracks})});
    })}},
    setTimeout(fn,ms){timers.set(++serial,{fn,ms});return serial;},
    clearTimeout(key){timers.delete(key);},
    rpc(name,{task,payload}){
      assert.equal(name,"academy_room96");
      return new Promise((resolve,reject)=>requests.push({task,payload,resolve,reject}));
    }
  });
  const buttons=()=>nodes.voiceControls96.children;
  const button=name=>{
    const found=buttons().find(b=>b.textContent===name);
    assert.ok(found,"missing "+name);
    return found;
  };
  function take(task){
    const req=requests.shift();
    assert.equal(req?.task,task);
    return req;
  }
  async function reply(task,data){
    const req=take(task);req.resolve(data);await flush();return req.payload;
  }
  function fire(ms){
    const entry=[...timers].find(([,timer])=>timer.ms===ms);
    assert.ok(entry,"missing timer "+ms);
    timers.delete(entry[0]);entry[1].fn();
  }
  function assertLocked(){
    assert.match(nodes.voiceTitle96.textContent,/18\+/);
    assert.match(nodes.voiceInfo96.textContent,/Both players.*My Account/);
    assert.equal(buttons().length,0);
    assert.equal(requests.length,0);
    assert.equal(timers.size,0);
    assert.equal(nodes.peer96.srcObject,null);
    assert.ok(peers.every(p=>p.closed));
  }
  selectGame("game");
  return {selectGame,nodes,buttons,button,click:name=>{button(name).onclick();},
    microphones,requests,peers,events,document,take,reply,fire,assertLocked};
}
async function startMic(f,grant=ready){
  await f.reply("status",grant);
  f.click("Join with microphone");
  assert.equal(f.microphones.length,0);
  await f.reply("status",grant);
  assert.equal(f.microphones.length,1);
  return f.microphones[0];
}
async function startPeer(f,grant=ready){
  const mic=await startMic(f,grant);
  mic.allow();await flush();
  assert.equal(mic.track.enabled,false);
  assert.equal(f.peers.length,0);
  await f.reply("status",grant);
  assert.equal(f.peers.length,1);
  return mic;
}
{
  const f=fixture();
  assert.equal(f.buttons().length,0);
  await f.reply("status",locked);
  f.events.visibilitychange();f.events.online();f.events.focus();
  f.assertLocked();
  f.nodes.voice96.open=true;
  f.nodes.voice96.ontoggle();
  assert.equal(f.buttons().length,0);
  await f.reply("status",off);
  const stale=f.button("Request voice");
  stale.onclick();
  await f.reply("ask",locked);
  stale.onclick();
  f.assertLocked();
}
{
  const f=fixture(),old=f.take("status");
  f.selectGame("next");
  await f.reply("status",locked);
  old.resolve(ready);await flush();
  f.assertLocked();
}
{
  const f=fixture();
  await f.reply("status",ready);
  f.click("Join with microphone");
  await f.reply("status",locked);
  assert.equal(f.microphones.length,0);
  f.assertLocked();
}
{
  const f=fixture();
  await f.reply("status",{...ready,state:"invited",caller:false});
  f.click("Accept voice");
  await f.reply("accept",locked);
  f.assertLocked();
}
for(const invalid of [{state:"expired"},{...ready,error:"slow"},null]){
  const f=fixture();
  await f.reply("status",ready);
  f.click("Join with microphone");
  await f.reply("status",invalid);
  assert.equal(f.microphones.length,0);
  assert.equal(f.buttons()[0].textContent,"Retry");
}
{
  const f=fixture(),mic=await startMic(f);
  f.fire(1400);
  await f.reply("status",locked);
  mic.allow();await flush();
  assert.ok(mic.track.stopped);
  assert.equal(f.peers.length,0);
  f.assertLocked();
}
{
  const f=fixture(),mic=await startMic(f);
  mic.allow();await flush();
  await f.reply("status",{...ready,call:"changed"});
  assert.ok(mic.track.stopped);
  assert.equal(f.peers.length,0);
  assert.equal(f.requests.length,0);
}
{
  const f=fixture(),mic=await startPeer(f);
  await f.reply("status",locked); // right before offer
  assert.ok(mic.track.stopped);
  f.assertLocked();
}
{
  const f=fixture(),mic=await startPeer(f);
  await f.reply("status",ready);
  const offer=await f.reply("offer",locked);
  assert.equal(offer.sdp,sdp);
  assert.ok(mic.track.stopped);
  f.assertLocked();
}
{
  const f=fixture(),other={...ready,caller:false,sdp};
  const mic=await startPeer(f,other);
  await f.reply("status",other); // receive offer
  await f.reply("status",other); // permission before answering
  await f.reply("answer",locked);
  assert.ok(mic.track.stopped);
  f.assertLocked();
}
{
  const f=fixture(),mic=await startPeer(f);
  await f.reply("status",ready);
  await f.reply("offer",ready);
  await f.reply("status",{...ready,sdp});
  f.click("Mute");
  assert.equal(mic.track.enabled,false);
  f.click("Unmute");
  assert.equal(mic.track.enabled,true);
  f.fire(1400);
  await f.reply("status",locked);
  assert.ok(mic.track.stopped);
  f.assertLocked();
}
{
  const f=fixture(),mic=await startPeer(f);
  await f.reply("status",ready);
  await f.reply("offer",ready);
  const delayed=f.take("status");
  f.fire(15000);
  delayed.resolve(ready);await flush();
  assert.ok(mic.track.stopped&&f.peers[0].closed);
  assert.equal(f.buttons()[0].textContent,"Retry");
}
{
  const f=fixture(),mic=await startPeer(f);
  const pending=f.take("status");
  f.document.hidden=true;f.events.visibilitychange();
  assert.ok(mic.track.stopped&&f.peers[0].closed);
  pending.resolve(ready);await flush();
  await f.reply("leave",off);
  assert.equal(f.requests.length,0);
  assert.equal(f.buttons().length,0);
}
console.log("Voice eligibility, stale response, media teardown, signaling and heartbeat tests passed.");
