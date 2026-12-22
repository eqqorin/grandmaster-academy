import {rpc} from "./gallery.js?v=122";

// Only a mutually accepted live game may exchange connection descriptions.
// Audio goes directly to the opponent. Microphone access always needs a separate tap.
export function setupVoice(){
  const el=id=>document.getElementById(id);
  const box=el("voice96"), title=el("voiceTitle96"), info=el("voiceInfo96"),
        controls=el("voiceControls96"), status=el("voiceStatus96"), audio=el("peer96");
  const supported=window.isSecureContext && crypto.randomUUID && window.RTCPeerConnection && navigator.mediaDevices?.getUserMedia;
  const tab=supported?crypto.randomUUID():null;
  const privacy="Direct audio may reveal your IP address to your opponent. Both players must agree. The Academy does not record calls.";
  let id=null, state="off", call, caller, pc, stream, timer, expiry, epoch=0,
      busy=false, joining=false, muted=false, blockedAudio=false, offline=false, micError="", rendered="";
  const ask=(task,payload={})=>rpc("academy_room96",{task,payload:{id,tab,call,...payload}});
  function clearMedia(){
    clearTimeout(expiry);
    const old=pc;
    pc=null;
    if(old){old.onconnectionstatechange=old.ontrack=null;old.close();}
    stream?.getTracks().forEach(t=>t.stop());
    stream=null;audio.srcObject=null;
    muted=blockedAudio=joining=false;micError="";
  }
  function reset(){
    epoch++;clearTimeout(timer);clearMedia();
    call=null;state="off";busy=offline=false;rendered="";
  }
  function button(label,action,primary=false){
    const b=document.createElement("button");
    b.type="button";b.textContent=label;
    b.onclick=action;
    if(primary)b.className="primary";
    controls.append(b);
  }
  function draw(){
    const connected=pc?.connectionState==="connected";
    const signature=[state,connected,joining,!!pc,muted,blockedAudio,offline,micError].join("/");
    if(signature===rendered)return;
    rendered=signature;controls.replaceChildren();status.textContent=micError;
    box.classList.toggle("attention",state==="invited");
    const label={off:"Off",pending:"Invitation sent",invited:"Invitation received",closed:"Closed",
      elsewhere:"Open in another tab",ready:connected?(muted?"Muted":"Live"):pc?"Connecting":"Accepted"}[state];
    title.textContent="Voice chat · "+(supported?label:"Unavailable");
    info.textContent="";
    if(!supported){info.textContent="Use a browser with microphone and WebRTC support.";return;}
    if(offline){status.textContent="Voice unavailable. Check your connection.";button("Retry",()=>sync());return;}
    if(state==="off"){
      info.textContent=privacy;
      button("Request voice",()=>sync("ask"));
    }else if(state==="pending"){
      info.textContent="Waiting for your opponent. Your microphone is off.";
      button("Withdraw",()=>stop("leave"));
    }else if(state==="invited"){
      info.textContent=privacy;
      button("Accept voice",()=>sync("accept"),true);
      button("Decline",()=>sync("decline"));
    }else if(state==="ready"){
      info.textContent=connected?"Leaving this tab or entering focus mode ends voice.":pc?"Waiting for the other microphone and a direct connection.":"You both agreed. Your microphone stays off until you join.";
      if(!pc&&!joining)button("Join with microphone",join,true);
      if(joining)info.textContent="Waiting for microphone permission…";
      if(stream){
        button(muted?"Unmute":"Mute",()=>{
          muted=!muted;stream.getAudioTracks().forEach(t=>t.enabled=!muted);draw();
        });
      }
      if(blockedAudio)button("Play audio",()=>play(pc));
      button("Leave voice",()=>stop("leave"));
      button("Report",()=>{if(confirm("Leave and report this voice call to support? No audio will be attached."))stop("flag");});
    }else if(state==="closed")info.textContent="Voice is off for this game.";
    else info.textContent="Return to the original tab to control this call.";
  }
  async function play(peer){
    try{await audio.play();if(peer===pc){blockedAudio=false;draw();}}
    catch{if(peer===pc){blockedAudio=true;draw();}}
  }
  function schedule(){
    clearTimeout(timer);
    if(!id||!supported||document.hidden||document.body.dataset.focus84||state==="closed")return;
    timer=setTimeout(()=>sync(),state==="ready"?(pc?.connectionState==="connected"?5000:1400):
        state==="pending"?2400:box.open?4500:9500);
  }
  function stop(task,reason=""){
    const req=ask(task);
    reset();
    const gen=epoch;
    state=task==="flag"?"closed":"off";
    micError=reason;draw();
    busy=true;
    req.then(()=>{
      if(gen!==epoch)return;
      if(task==="flag")status.textContent="Call reported to support.";
    }).catch(()=>{
      if(gen===epoch)status.textContent="Microphone off. Could not confirm the request.";
    }).finally(()=>{if(gen===epoch){busy=false;schedule();}});
  }
  function fail(){
    if(!pc)return;
    stop("leave","Couldn’t connect directly. Try a different network or use match chat.");
  }
  async function signal(peer,type){
    const desc=type==="offer"?await peer.createOffer():await peer.createAnswer();
    if(peer!==pc)return;
    await peer.setLocalDescription(desc);
    // Send one bounded SDP per side, including all gathered ICE candidates.
    if(peer.iceGatheringState!=="complete")await new Promise(resolve=>{
      const finish=()=>{clearTimeout(limit);peer.removeEventListener("icegatheringstatechange",check);resolve();};
      const check=()=>{if(peer.iceGatheringState==="complete")finish();};
      const limit=setTimeout(finish,6500);
      peer.addEventListener("icegatheringstatechange",check);
      check();
    });
    if(peer!==pc)return;
    if(!peer.localDescription.sdp.includes("a=candidate:")){fail();return;}
    const result=await ask(type,{sdp:peer.localDescription.sdp});
    if(peer===pc&&(result.state!=="ready"||result.call!==call))fail();
  }
  async function join(){
    if(state!=="ready"||joining||pc||offline||document.hidden||document.body.dataset.focus84)return;
    const gen=epoch;
    joining=true;micError="";draw();
    let media;
    try{
      media=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});
    }catch{
      if(gen===epoch){joining=false;micError="Microphone unavailable. Check site permissions or use text chat.";draw();}
      return;
    }
    if(gen!==epoch||state!=="ready"||document.hidden){media.getTracks().forEach(t=>t.stop());return;}
    stream=media;joining=false;
    try{
      const peer=pc=new RTCPeerConnection({iceServers:[{urls:"stun:stun.cloudflare.com:3478"}]});
      const track=stream.getAudioTracks()[0];
      track.onended=()=>{if(peer===pc)stop("leave","Microphone disconnected.");};
      peer.addTrack(track,stream);
      peer.ontrack=e=>{
        if(peer!==pc||e.track.kind!=="audio")return;
        audio.srcObject=new MediaStream([e.track]);play(peer);
      };
      peer.onconnectionstatechange=()=>{
        if(peer!==pc)return;
        if(["failed","disconnected","closed"].includes(peer.connectionState)){fail();return;}
        if(peer.connectionState==="connected")clearTimeout(expiry);
        draw();
      };
      expiry=setTimeout(fail,32000);
      draw();
      if(caller)await signal(peer,"offer");
      if(peer===pc)sync();
    }catch{if(gen===epoch)stop("leave","Voice connection unavailable. Try match chat.");}
  }
  async function sync(task="status"){
    if(!id||!supported||document.hidden||document.body.dataset.focus84)return;
    if(busy){
      if(task!=="status")status.textContent="Checking the call. Please try again in a moment.";
      return;
    }
    const gen=epoch;
    busy=true;clearTimeout(timer);
    try{
      const data=await ask(task,{received:!!pc?.remoteDescription});
      if(gen!==epoch)return;
      if(data.error==="slow"){
        if(pc||joining){stop("leave","Voice paused. Microphone off.");return;}
        status.textContent="Please wait before trying again.";return;}
      if(!["off","pending","invited","ready","closed","elsewhere"].includes(data.state))throw Error();
      if((call&&data.call!==call)||(state==="ready"&&data.state!=="ready")){
        reset();
        if(data.state==="closed")state="closed";
        draw();schedule();return;
      }
      state=data.state;call=data.call;caller=data.caller;offline=false;
      draw();
      if(state==="ready"&&data.sdp&&pc&&!pc.remoteDescription){
        const peer=pc;
        const sections=data.sdp.split(/\r?\nm=/);
        if(sections.length!==2||!sections[1].startsWith("audio "))throw Error();
        await peer.setRemoteDescription({type:caller?"answer":"offer",sdp:data.sdp});
        if(peer===pc&&!caller)await signal(peer,"answer");
      }
    }catch{
      if(gen!==epoch)return;
      if(pc||joining){stop("leave","Connection lost. Microphone off.");return;}
      offline=true;draw();
    }finally{if(gen===epoch){busy=false;schedule();}}
  }
  box.ontoggle=()=>{if(box.open)sync();};
  function suspend(){
    clearTimeout(timer);
    if(pc||joining||state==="ready")stop("leave","Voice stopped when the call controls were hidden.");
  }
  // Focus mode hides the controls, so it must never leave a live mic behind.
  new MutationObserver(()=>document.body.dataset.focus84?suspend():sync())
    .observe(document.body,{attributes:true,attributeFilter:["data-focus84"]});
  document.addEventListener("visibilitychange",()=>document.hidden?suspend():sync());
  window.addEventListener("pagehide",suspend);
  window.addEventListener("offline",suspend);
  return next=>{
    if(id===next)return;
    if(id&&call&&(state==="ready"||state==="pending"))ask("leave").catch(()=>{});
    reset();id=next;box.open=false;box.hidden=!id;
    if(id){draw();sync();}
  };
}
