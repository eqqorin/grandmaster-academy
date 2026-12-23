(() => {
  const key = "gm-sound-v1";
  let settings = { enabled: true, volume: 0.5 };
  try { const saved = JSON.parse(localStorage.getItem(key)); if(saved && typeof saved.enabled === "boolean" && Number.isFinite(saved.volume)) settings = {enabled:saved.enabled,volume:Math.max(0,Math.min(1,saved.volume))}; } catch {}
  const names=['Academy','Walnut','Blitz','Glass'];
  let standard=1,fast=2,quick=false;
  try{
    const saved=JSON.parse(localStorage.getItem('gm-packs196'));
    if(names.includes(saved?.standard))standard=names.indexOf(saved.standard);
    if(names.includes(saved?.fast))fast=names.indexOf(saved.fast);
  }catch{}
  const active=()=>quick?fast:standard;
  let ctx, buffers=new Map();
  function warm(){
    const audio=ctx;
    if(!audio)return;
    const packs=[...new Set([active(),standard,fast,0,1,2,3])];
    function next(){
      if(audio!==ctx||!packs.length)return;
      const p=packs.shift();
      try{sample(p,false);sample(p,true)}catch{}
      if(packs.length)setTimeout(next,16);
    }
    setTimeout(next,0);
  }
  function unlock() {
    if (!settings.enabled) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      if(!ctx || ctx.state==="closed") {ctx = new Audio();buffers.clear();warm()}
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
  function sample(p,h){
    const key=p*2+Number(h);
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

  function knock(t,p,heavy=false){
    const src=ctx.createBufferSource(),gain=ctx.createGain();
    src.buffer=sample(p,heavy);gain.gain.value=settings.volume;
    src.connect(gain);gain.connect(ctx.destination);src.start(t);
  }
  function play(type,p=active()){
    if(!settings.enabled || !settings.volume || !tones[type] && type!=="castle") return;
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
      let t=ctx.currentTime;
      if(["move","capture","check","castle"].includes(type)){knock(t,p,type==="capture"||type==="check");if(type==="castle"||type==="check")knock(t+[.075,.097,.062,.105][p],p);return;}
      for(let [freq,duration] of tones[type]){
        freq*=[1,.75,1.12,1.25][p];duration*=[1,1.18,.72,1.22][p];
        if(p){
          const overtone=ctx.createOscillator(), amp=ctx.createGain();
          overtone.frequency.value=freq*[2,2,3,2.71][p];
          amp.gain.setValueAtTime(.0001,t);
          amp.gain.exponentialRampToValueAtTime(.18*settings.volume*[0,.3,.21,.24][p]+.0001,t+.005);
          amp.gain.exponentialRampToValueAtTime(.0001,t+duration);
          overtone.connect(amp);amp.connect(ctx.destination);overtone.start(t);overtone.stop(t+duration+.01);
        }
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
  window.academySound={play,finish,
    setFast(value){quick=!!value},
    pack:()=>names[active()],delayed(cue,ms){if(settings.enabled&&settings.volume)setTimeout(()=>play(cue),ms)},move(m,delay=0){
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
  window.addEventListener('visit',e=>{
    if(e.detail!=='online')quick=e.detail==='rush';
  });
  function attachControls(){
    const enabled=(globalThis.academyViews ?? document).getElementById("soundEnabled"), volume=(globalThis.academyViews ?? document).getElementById("soundVolume"), test=(globalThis.academyViews ?? document).getElementById("soundTest");
    if(!enabled||!volume||!test)return;
    enabled.checked=settings.enabled;volume.value=Math.round(settings.volume*100);
    enabled.addEventListener("change",()=>window.academySound.configure({enabled:enabled.checked}));
    volume.addEventListener("input",()=>window.academySound.configure({volume:Number(volume.value)/100}));
    const labels={move:'Move',capture:'Capture',castle:'Castle',check:'Check',warning:'Low time',mateWin:'Mate · win',mateLoss:'Mate · loss',draw:'Draw',correct:'Correct',incorrect:'Incorrect',message:'Message',win:'Win',loss:'Loss',resignWin:'Resignation · win',resignLoss:'Resignation · loss',timeWin:'Time · win',timeLoss:'Time · loss',timeDraw:'Time · draw'};

    const main=(globalThis.academyViews ?? document).getElementById('standard196'), speed=(globalThis.academyViews ?? document).getElementById('fast196'),cue=(globalThis.academyViews ?? document).getElementById('cue196');
    for(const name of names)for(const sel of [main,speed])sel.add(new Option(name,name));
    main.value=names[standard];speed.value=names[fast];
    for(const [id,name] of Object.entries(labels))cue.add(new Option(name,id));
    function save(){
      standard=names.indexOf(main.value);fast=names.indexOf(speed.value);
      try{localStorage.setItem('gm-packs196',JSON.stringify({standard:main.value,fast:speed.value}))}catch{}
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
      test.disabled=(globalThis.academyViews ?? document).getElementById('fastTest196').disabled=!settings.enabled||!settings.volume;
      if(status)status.textContent=!settings.enabled?"Sounds are off.":!settings.volume?"Volume is at zero.":"";
    }
    enabled.addEventListener('change',sync);volume.addEventListener('input',sync);sync();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",attachControls);
  else attachControls();
})();
