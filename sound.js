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
      if(!ctx || ctx.state==="closed") ctx = new Audio();
      if(ctx.state === "suspended" || ctx.state==="interrupted") ctx.resume().catch(()=>{});
    } catch {}
  }
  document.addEventListener("pointerdown",unlock,{capture:true,passive:true});
  // On iOS touch activation may first become available at release. Unlock
  // before the board's pointerup listener, also after calls or app switching.
  window.addEventListener("pointerup",unlock,{capture:true,passive:true});
  document.addEventListener("keydown",unlock,{capture:true});
  const tones = {message:[[740,.05],[988,.085]],move:[[430,.045]],capture:[[220,.065]],check:[[650,.09]],correct:[[523,.09],[784,.13]],incorrect:[[220,.13]],win:[[523.25,.12],[659.25,.12],[783.99,.12],[1046.5,.28]],loss:[[392,.12],[262,.18]],warning:[[880,.045]]};
  // A distinct rhythm signals the finish even when a player looks away.
  // All cues use the same saved sound preference and volume as board moves.
  Object.assign(tones,{
    mateWin:[[523,.10],[659,.10],[784,.11],[1047,.39]],
    mateLoss:[[659,.11],[494,.12],[392,.13],[262,.35]],
    resignWin:[[523,.19],[784,.30]],
    resignLoss:[[494,.19],[330,.30]],
    timeWin:[[988,.05],[988,.05],[988,.05],[1175,.27]],
    timeLoss:[[988,.05],[988,.05],[988,.05],[294,.27]],
    timeDraw:[[988,.05],[988,.05],[988,.05],[659,.27]],
    draw:[[523,.16],[587,.15],[523,.26]],
  });
  function finish({result,reason},side) {
    if(!["1-0","0-1","1/2-1/2"].includes(result))return;
    const drawn=result==="1/2-1/2";
    const won=!side || result===(side==="w"?"1-0":"0-1");
    const cause=/^time|flag/i.test(reason)?"time":/resign/i.test(reason)?"resign":/checkmate/i.test(reason)?"mate":"";
    const cue=drawn?(cause==="time"?"timeDraw":"draw")
      :cause?cause+(won?"Win":"Loss"):won?"win":"loss";
    window.academySound.play(cue);
  }
  function knock(t,heavy=false) {
    const length=heavy?.095:.065, rate=ctx.sampleRate;
    const buffer=ctx.createBuffer(1,Math.ceil(rate*length),rate), data=buffer.getChannelData(0);
    let smooth=0;
    for(let i=0;i<data.length;i++){
      const x=i/rate, noise=Math.random()*2-1;
      smooth=.65*smooth+.35*noise;
      data[i]=(.55*smooth*Math.exp(-x*95)+.32*Math.sin(2*Math.PI*(heavy?210:340)*x)*Math.exp(-x*65)+.13*Math.sin(2*Math.PI*1050*x)*Math.exp(-x*150))*Math.min(1,x*2000);
    }
    const src=ctx.createBufferSource(), gain=ctx.createGain();
    src.buffer=buffer;gain.gain.value=.65*settings.volume;
    src.connect(gain);gain.connect(ctx.destination);src.start(t);
  }
  function play(type) {
    if(!settings.enabled || !settings.volume || !tones[type] && type!=="castle") return;
    unlock();
    if(!ctx)return;
    if(ctx.state !== "running"){
      const audio=ctx, requested=performance.now();
      audio.resume().then(()=>{
        if(ctx===audio && ctx.state==="running" && performance.now()-requested<600)play(type);
      }).catch(()=>{});
      return;
    }
    try {
      let t=ctx.currentTime;
      if(["move","capture","check","castle"].includes(type)){knock(t,type==="capture"||type==="check");if(type==="castle"||type==="check")knock(t+.075);return;}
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
  window.academySound={play,finish,delayed(cue,ms){if(settings.enabled&&settings.volume)setTimeout(()=>play(cue),ms)},move(m,delay=0){
    if(!m || !settings.enabled || !settings.volume)return;
    const cue=/[+#]$/.test(m.san)?"check":m.san.startsWith("O-O")?"castle":m.captured?"capture":"move";
    if(delay)setTimeout(()=>play(cue),delay);
    else play(cue);
  }, getSettings:()=>({...settings}), configure(next){
    if(typeof next.enabled==="boolean")settings.enabled=next.enabled;
    if(Number.isFinite(next.volume))settings.volume=Math.max(0,Math.min(1,next.volume));
    try{localStorage.setItem(key,JSON.stringify(settings));}catch{}
    unlock();
  }};
  function attachControls(){
    const enabled=document.getElementById("soundEnabled"), volume=document.getElementById("soundVolume"), test=document.getElementById("soundTest");
    if(!enabled||!volume||!test)return;
    enabled.checked=settings.enabled;volume.value=Math.round(settings.volume*100);
    enabled.addEventListener("change",()=>window.academySound.configure({enabled:enabled.checked}));
    volume.addEventListener("input",()=>window.academySound.configure({volume:Number(volume.value)/100}));
    test.addEventListener("click",async()=>{unlock();try{if(ctx)await ctx.resume();}catch{}play("move");});
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",attachControls);
  else attachControls();
})();
