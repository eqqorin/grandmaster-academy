(() => {
  
  const key = "gm-sound-v1";
  let settings = { enabled: true, volume: 0.5 };
  try { const saved = JSON.parse(localStorage.getItem(key)); if(saved && typeof saved.enabled === "boolean" && Number.isFinite(saved.volume)) settings = {enabled:saved.enabled,volume:Math.max(0,Math.min(1,saved.volume))}; } catch {}
  const names=["Wood Tactile","Studio Crisp","Arcade Minimal","Academy","Walnut","Blitz","Glass"];
  const studio=["Academy Hall","FIDE Broadcast","Marble Sanctuary","Zen Focus"];
  const firstStudio=names.length;
  names.push(...studio);
  let quick=false,output;
  const saved=window.academyBoardTheme?.read().audio;
  let previous;
  try{previous=JSON.parse(localStorage.getItem("gm-packs196"))}catch{}
  const previousPack=names.includes(previous?.standard)?previous.standard:studio[0];
  const previousFast=names.includes(previous?.fast)?previous.fast:previousPack;
  let standard=names.indexOf(names.includes(saved?.pack)?saved.pack:previousPack);
  let fast=names.includes(saved?.fast)?names.indexOf(saved.fast):names.indexOf(previousFast);
  if(typeof saved?.muted==="boolean")settings.enabled=!saved.muted;
  if(Number.isFinite(saved?.volume))settings.volume=Math.max(0,Math.min(1,saved.volume));
  function persist(){
    const audio={pack:names[standard],fast:names[fast],muted:!settings.enabled,volume:settings.volume};
    try{localStorage.setItem("gm-packs196",JSON.stringify({standard:audio.pack,fast:audio.fast}))}catch{}
    if(window.saveAppearance233)window.saveAppearance233({audio});
    else try{localStorage.setItem("gm-appearance",JSON.stringify({...window.academyBoardTheme.read(),audio}))}catch{}
  }
  const active=()=>quick?fast:standard;
  let ctx, buffers=new Map();
  function warm(){
    const audio=ctx;
    if(!audio)return;
    const packs=active()>=firstStudio?studio.map((_,i)=>i+firstStudio):active()<3?[0,1,2]:[3,4,5,6];
    function next(){
      if(audio!==ctx||!packs.length)return;
      const p=packs.shift();
      try{impact(p,false);impact(p,true)}catch{}
      if(packs.length)setTimeout(next,16);
    }
    setTimeout(next,0);
  }
  function unlock() {
    if (!settings.enabled) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      if(!ctx || ctx.state==="closed") {ctx = new Audio({latencyHint:"interactive"});output=ctx.createGain();output.gain.value=settings.volume;output.connect(ctx.destination);buffers.clear();warm()}
      if(ctx.state === "suspended" || ctx.state==="interrupted") ctx.resume().catch(()=>{});
    } catch {}
  }
  document.addEventListener("click",unlock,true);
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
  // Precompute the transient and swept resonance once per profile. Audio
  // clock scheduling keeps the second impact independent of rendering.
  // Render a contact transient once at the device sample rate. The two
  // poles in the stone model ring at fixed frequencies regardless of rate.
  function studioImpact(profile,heavy){
    const key="studio-"+profile+"-"+heavy;
    if(buffers.has(key))return buffers.get(key);
    const rate=ctx.sampleRate, tau=2*Math.PI/rate;
    const length=[.17,.042,.24,.125][profile];
    const buffer=ctx.createBuffer(1,Math.ceil(rate*length),rate);
    const data=buffer.getChannelData(0);
    const cutoff=[1800,3500,2400,590][profile], alpha=1-Math.exp(-tau*cutoff);
    const floor=[58,165,320,122][profile], top=[135,420,320,185][profile];
    function band(hz,q){
      const w=tau*hz,a=Math.sin(w)/(2*q),b=a/(1+a);
      const c=2*Math.cos(w)/(1+a),d=(1-a)/(1+a);
      let x1=0,x2=0,y1=0,y2=0;
      return input=>{
        const out=b*(input-x2)+c*y1-d*y2;
        x2=x1;x1=input;y2=y1;y1=out;
        return out;
      };
    }
    const body=band(320,37),rim=band(740,63);
    let seed=heavy?1879:331,phase=0,contact=0,peak=0;
    for(let i=0;i<data.length;i++){
      const t=i/rate;
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      contact+=alpha*(seed/2147483648-1-contact);
      const tap=contact*Math.exp(-t*(heavy?145:260));
      phase+=tau*(floor+(top-floor+(heavy?85:0))*Math.exp(-t*49));
      const wave=Math.sin(phase),env=Math.exp(-6*t/length);
      let sample;
      if(profile===2)sample=body(tap)*5+rim(tap)*(heavy?6:4)+tap*.12;
      else{
        const weight=profile===3?.07:profile===1?.38:.23;
        const click=profile===3?.25:profile===1?1.45:.85;
        sample=env*(wave+weight*Math.sin(phase*2.64)*Math.exp(-42*t))+
          tap*click*(heavy?1.65:1);
      }
      data[i]=sample*Math.min(1,t*(profile===3?420:2600),(length-t)*500);
      peak=Math.max(peak,Math.abs(data[i]));
    }
    const scale=[.46,.38,.33,.24][profile]*(heavy?1.18:1)/Math.max(.001,peak);
    for(let i=0;i<data.length;i++)data[i]*=scale;
    buffers.set(key,buffer);
    return buffer;
  }
  function impact(p,heavy){
    if(p>=firstStudio)return studioImpact(p-firstStudio,heavy);
    if(p>=3)return legacyImpact(p-3,heavy);
    const key=2*p+Number(heavy);
    if(buffers.has(key))return buffers.get(key);
    const rate=ctx.sampleRate, length=[.17,.115,.09][p];
    const buffer=ctx.createBuffer(1,Math.ceil(rate*length),rate);
    const data=buffer.getChannelData(0);
    let phase=0, filtered=0, low=0;
    for(let i=0;i<data.length;i++){
      const t=i/rate;
      const hz=(heavy?80:65)+(heavy?140:75)*Math.exp(-t*47);
      phase+=2*Math.PI*hz/rate;
      const wave=Math.sin(phase);
      const body=p===2?Math.asin(wave)*.72:wave+.18*Math.sin(phase*2.51);
      low+=(body-low)*(1-Math.exp(-2*Math.PI*[780,1850,1250][p]/rate));
      const noise=Math.random()*2-1;
      filtered+=.48*(noise-filtered);
      const snap=(noise-filtered)*(heavy?.58:.19)*[1,1.35,.3][p];
      data[i]=Math.min(1,t*2600)*(.57*low*Math.exp(-6*t/length)+snap*Math.exp(-t*(heavy?115:240)));
    }
    buffers.set(key,buffer);
    return buffer;
  }
  function legacyImpact(p,h){
    const key=6+p*2+Number(h);
    if(buffers.has(key))return buffers.get(key);
    let sm=0, f=[[340,210],[240,155],[650,365],[1050,655]][p][+h];
    const b=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*[h?.095:.065,.16,.063,.24][p]),ctx.sampleRate);
    const data=b.getChannelData(0);
    const sin=(freq,x)=>Math.sin(2*Math.PI*freq*x),e=Math.exp;
    for(let i=0;i<data.length;i++){
      const x=i/ctx.sampleRate;
      sm=.65*sm+.35*(Math.random()*2-1);
      data[i]=Math.min(1,x*2000)*(
        p===0?.65*(.55*sm*e(-95*x)+.32*sin(f,x)*e(-65*x)+.13*sin(1050,x)*e(-150*x)):
        p===1?.29*sin(f,x)*e(-36*x)+.12*sin(f*2.54,x)*e(-60*x)+.26*sm*e(-100*x):
        p===2?.24*sin(f,x)*e(-107*x)+.16*sin(2200,x)*e(-165*x)+.48*sm*e(-130*x):
        .145*sin(f,x)*e(-24*x)+.055*sin(f*2.71,x)*e(-39*x)+.11*sm*e(-120*x));
    }
    buffers.set(key,b);
    return b;
  }


  function knock(t,p,heavy=false,level=1){
    const src=ctx.createBufferSource(),gain=ctx.createGain();
    src.buffer=impact(p,heavy);gain.gain.value=level;
    src.connect(gain);gain.connect(output);src.start(t);
  }
  function ping(t,p,hz,duration,level=.16){
    if(p>=firstStudio){
      const profile=p-firstStudio;
      duration*=[1,.52,1.24,.84][profile];
      level*=[.88,.71,.72,.53][profile];
      p=0;
    }
    if(p>=3){
      duration*=[1,1.18,.72,1.22][p-3];
      p=[0,0,2,1][p-3];
    }
    const o=ctx.createOscillator(),g=ctx.createGain();
    o.type=["sine","triangle","triangle"][p];
    o.frequency.value=hz;
    g.gain.setValueAtTime(.0001,t);
    g.gain.exponentialRampToValueAtTime(level*[1,.88,.38][p],t+.003);
    g.gain.exponentialRampToValueAtTime(.0001,t+duration*[1,.82,.58][p]);
    o.connect(g);g.connect(output);o.start(t);o.stop(t+duration+.01);
  }
  function play(type,p=active()){
    if(!settings.enabled || !settings.volume) return;
    unlock();
    if(!ctx)return;
    if(ctx.state !== "running"){
      const audio=ctx, requested=performance.now();
      audio.resume().then(()=>{
        if(ctx===audio && ctx.state==="running" && performance.now()-requested<600)play(type,p);
      }).catch(()=>{});
      return;
    }
    try {
      const t=ctx.currentTime;
      if(p>=firstStudio){
        const profile=p-firstStudio;
        if(type==="capture"){
          knock(t,p,true);
          return knock(t+[.027,.012,.035,.042][profile],p,false,.62);
        }
        if(type==="check"||type==="mateWin"||type==="mateLoss"||type==="promote"){
          // One struck bell with simultaneous partials, no backing track.
          const [a,b]=[[659,987],[820,1260],[320,740],[392,587]][profile];
          const finish=type!=="check", ratio=type==="mateLoss"?.5:type==="promote"?1.25:1;
          if(finish){
            knock(t,p,type!=="promote",.52);
            ping(t,p,ratio*a*2.07,.105,.047);
          }
          ping(t,p,ratio*a,finish?.56:.29,.17);
          return ping(t,p,ratio*b,finish?.37:.19,.095);
        }
      }
      switch(type){
        case "interface": return knock(t,p,false,.12);
        case "move": return knock(t,p);
        case "capture": knock(t,p,true);return knock(t+.029,p,true,.55);
        case "castle": knock(t,p);return knock(t+.075,p,false,.83);
        case "check": ping(t,p,587,.33);return ping(t,p,880,.25,.11);
        case "promote": return [523,659,784].forEach((hz,i)=>ping(t+i*.068,p,hz,.25));
        case "illegal": case "incorrect": return ping(t,0,95,.135,.32);
        case "start": knock(t,p,false,.55);return [523,784].forEach(hz=>ping(t,p,hz,.145,.1));
      }
      // Reuse the Academy result tones as compact simultaneous alerts.
      const result=/win|loss|draw/i.test(type);
      (type.startsWith("time")?tones[type]?.slice(-2):tones[type]?.slice(0,3))?.forEach(([hz,d],i)=>ping(t+(result?0:i*.09),p,hz,result?.42:d,.12));
    } catch {}
  }
  window.AcademyAudio=window.academySound=window.SoundEngine={play,finish,names,studio,attachControls,
    setPack(name){
      if(!names.includes(name))return;
      standard=fast=names.indexOf(name);
      this.configure({});
    },
    setFast(value){quick=!!value},
    pack:()=>names[active()],delayed(cue,ms){if(settings.enabled&&settings.volume)setTimeout(()=>play(cue),ms)},move(m,delay=0){
    if(!m || !settings.enabled || !settings.volume)return;
    const cue=m.promotion?"promote":/[+#]$/.test(m.san)?"check":m.san?.startsWith("O-O")?"castle":m.captured?"capture":"move";
    if(delay)setTimeout(()=>play(cue),delay);
    else play(cue);
  }, getSettings:()=>({...settings}), configure(next){
    if(typeof next.enabled==="boolean")settings.enabled=next.enabled;
    if(Number.isFinite(next.volume))settings.volume=Math.max(0,Math.min(1,next.volume));
    if(output)output.gain.setValueAtTime(settings.enabled?settings.volume:0,ctx.currentTime);
    persist();
    window.dispatchEvent?.(new Event("soundChanged233"));
    unlock();
  }};
  window.addEventListener('visit',e=>{
    if(e.detail!=='online')quick=e.detail==='rush';
  });
  function attachControls(){
    const enabled=(globalThis.academyViews ?? document).getElementById("soundEnabled"), volume=(globalThis.academyViews ?? document).getElementById("soundVolume"), test=(globalThis.academyViews ?? document).getElementById("soundTest");
    if(!enabled||!volume||!test||enabled.dataset.bound233)return;
    enabled.dataset.bound233="1";
    enabled.checked=settings.enabled;volume.value=Math.round(settings.volume*100);
    enabled.addEventListener("change",()=>window.academySound.configure({enabled:enabled.checked}));
    volume.addEventListener("input",()=>window.academySound.configure({volume:Number(volume.value)/100}));
    const labels={start:'Start',promote:'Promotion',illegal:'Illegal move',move:'Move',capture:'Capture',castle:'Castle',check:'Check',warning:'Low time',mateWin:'Mate · win',mateLoss:'Mate · loss',draw:'Draw',correct:'Correct',incorrect:'Incorrect',message:'Message',win:'Win',loss:'Loss',resignWin:'Resignation · win',resignLoss:'Resignation · loss',timeWin:'Time · win',timeLoss:'Time · loss',timeDraw:'Time · draw'};

    const main=(globalThis.academyViews ?? document).getElementById('standard196'), speed=(globalThis.academyViews ?? document).getElementById('fast196'),cue=(globalThis.academyViews ?? document).getElementById('cue196');
    for(const name of [...studio,...names.slice(0,firstStudio)])for(const sel of [main,speed])sel.add(new Option(name,name));
    main.value=names[standard];speed.value=names[fast];
    for(const [id,name] of Object.entries(labels))cue.add(new Option(name,id));
    function save(){
      standard=names.indexOf(main.value);fast=names.indexOf(speed.value);
      persist();
    }
    main.onchange=speed.onchange=save;
    const status=(globalThis.academyViews ?? document).getElementById("soundStatus202");
    let lastPreview;
    function preview(pack){
      clearTimeout(lastPreview);
      const title=names[pack]+" · "+labels[cue.value];
      play(cue.value,pack);
      if(!status)return;
      status.textContent=title;
      lastPreview=setTimeout(()=>{
        if(!ctx)status.textContent="Audio is unavailable. Check browser audio support.";
        else if(ctx.state!=="running")status.textContent="Audio is paused. Tap Test again to resume.";
        else status.textContent=title+" · If silent, check the tab and device volume.";
      },650);
    }
    test.onclick=()=>preview(standard);
    (globalThis.academyViews ?? document).getElementById('fastTest196').onclick=()=>preview(fast);
    function sync(){
      clearTimeout(lastPreview);
      enabled.checked=settings.enabled;volume.value=Math.round(settings.volume*100);
      main.value=names[standard];speed.value=names[fast];
      test.disabled=(globalThis.academyViews ?? document).getElementById('fastTest196').disabled=!settings.enabled||!settings.volume;
      if(status)status.textContent=!settings.enabled?"Sounds are off.":!settings.volume?"Volume is at zero.":"";
    }
    window.addEventListener("soundChanged233",sync);
    enabled.addEventListener('change',sync);volume.addEventListener('input',sync);sync();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",attachControls);
  else attachControls();
})();
