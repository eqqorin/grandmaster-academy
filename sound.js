(() => {
  const key = "gm-sound-v1";
  let settings = { enabled: true, volume: 0.5 };
  try { const saved = JSON.parse(localStorage.getItem(key)); if(saved && typeof saved.enabled === "boolean" && Number.isFinite(saved.volume)) settings = {enabled:saved.enabled,volume:Math.max(0,Math.min(1,saved.volume))}; } catch {}
  let ctx;
  function unlock() {
    if (!settings.enabled) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      ctx ||= new Audio();
      if(ctx.state === "suspended") ctx.resume().catch(()=>{});
    } catch {}
  }
  document.addEventListener("pointerdown",unlock,{capture:true,passive:true});
  document.addEventListener("keydown",unlock,{capture:true});
  const tones = {move:[[430,.045]],capture:[[220,.065]],check:[[650,.09]],correct:[[523,.09],[784,.13]],incorrect:[[220,.13]],win:[[523,.1],[659,.1],[784,.2]],loss:[[392,.12],[262,.18]],warning:[[880,.045]]};
  function play(type) {
    if(!settings.enabled || !settings.volume || !tones[type]) return;
    unlock();
    if(!ctx)return;
    if(ctx.state !== "running"){ctx.resume().then(()=>{if(ctx.state==="running")play(type);}).catch(()=>{});return;}
    try {
      let t=ctx.currentTime;
      for(const [freq,duration] of tones[type]){
        const o=ctx.createOscillator(),g=ctx.createGain();
        o.type=type==="move"||type==="capture"?"triangle":"sine";
        o.frequency.setValueAtTime(freq,t);
        g.gain.setValueAtTime(.0001,t);
        g.gain.exponentialRampToValueAtTime(.18*settings.volume+.0001,t+.005);
        g.gain.exponentialRampToValueAtTime(.0001,t+duration);
        o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+duration+.01);
        t+=duration+.025;
      }
    } catch {}
  }
  window.academySound={play, getSettings:()=>({...settings}), configure(next){
    if(typeof next.enabled==="boolean")settings.enabled=next.enabled;
    if(Number.isFinite(next.volume))settings.volume=Math.max(0,Math.min(1,next.volume));
    try{localStorage.setItem(key,JSON.stringify(settings));}catch{}
    unlock();
  }};
  document.addEventListener("DOMContentLoaded",()=>{
    const enabled=document.getElementById("soundEnabled"), volume=document.getElementById("soundVolume"), test=document.getElementById("soundTest");
    if(!enabled||!volume||!test)return;
    enabled.checked=settings.enabled;volume.value=Math.round(settings.volume*100);
    enabled.addEventListener("change",()=>window.academySound.configure({enabled:enabled.checked}));
    volume.addEventListener("input",()=>window.academySound.configure({volume:Number(volume.value)/100}));
    test.addEventListener("click",async()=>{unlock();try{if(ctx)await ctx.resume();}catch{}play("move");});
  });
})();