const {chromium,webkit}=require('playwright');
const fs=require('node:fs'),http=require('node:http'),assert=require('node:assert/strict');
const safari=process.env.ENGINE==='webkit';
const server=http.createServer((req,res)=>{
  const file=new URL(req.url,'http://127.0.0.1').pathname.slice(1);
  // Native downloads leave the intercepted page in Chromium. Serve the real file on loopback.
  if(file==='resources/training-sheet.txt'){
    res.setHeader('Content-Type','text/plain; charset=utf-8');
    res.end(fs.readFileSync(file));return;
  }
  if(!/^(?:push118\.js|[a-zA-Z0-9-]+\.css)$/.test(file)||!fs.existsSync(file)){
    res.writeHead(404).end();return;
  }
  res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':'text/css');
  res.end(fs.readFileSync(file));
});
(async()=>{
  const browser=safari?await webkit.launch():await chromium.launch({channel:'chrome'});
  try{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const base='http://127.0.0.1:'+server.address().port+'/';
    // GitHub's Linux hosts have no hardware GPU. Use CPU rasterization for
    // timing on these hosts, preserving the device pixel ratio and compositor.
    // Keep the regular integration matrix on Playwright's default renderer.
    if(safari && process.platform==='linux'){
      const timing=await webkit.launch({env:{...process.env,WEBKIT_SKIA_ENABLE_CPU_RENDERING:'1'}});
      try{await require('./boards334.cjs')(timing)}finally{await timing.close()}
    }else await require('./boards334.cjs')(browser);
    await require('./vitals282.cjs')(browser);
    await require('./quick337.cjs')(browser);
    await require('./drills338.cjs')(browser);
    for(const w of [390,1440])await require('./push118.cjs')(browser,base,w);
    for(const w of [390,1440])await require('./landing226.cjs')(browser,w);
    for(const w of [320,390,768,1440])await require('./home268.cjs')(browser,w);
    for(const w of [320,390,768,1440])await require('./courses240.cjs')(browser,w);
    for(const w of [390,1440])await require('./public269.cjs')(browser,w,base);
    await require('./study243.cjs')(browser);
    const p=await browser.newPage();
    await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<!DOCTYPE html><title>Audio test</title>'}));
    await p.goto(base);
    // Render real oscillators, envelopes and samples without touching speakers.
    const count=await p.evaluate(async source=>{
      const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
      const keys=['start','promote','illegal','move','capture','check','castle','correct','incorrect','win','loss','draw','mateWin','mateLoss','timeWin','timeLoss','timeDraw','resignWin','resignLoss','message','warning'];
      let n=0;
      for(const name of ['Academy Hall','FIDE Broadcast','Marble Sanctuary','Zen Focus','Academy','Walnut','Blitz','Glass','Wood Tactile','Studio Crisp','Arcade Minimal']){
        localStorage.setItem('gm-packs196',JSON.stringify({standard:name,fast:name}));
        let audio,offset=0;
        window.AudioContext=class{
          constructor(){audio=new Offline(1,24000*(keys.length+1),24000)}
          get currentTime(){return offset}
          get sampleRate(){return audio.sampleRate}
          get destination(){return audio.destination}
          get state(){return 'running'}
          createOscillator(){return audio.createOscillator()}
          createBufferSource(){return audio.createBufferSource()}
          createGain(){return audio.createGain()}
          createBuffer(...a){return audio.createBuffer(...a)}
        };
        const tag=document.createElement('script');tag.textContent=source;document.body.append(tag);
        if(window.academySound.pack()!==name)throw Error('Pack mismatch');
        for(const key of keys){window.academySound.play(key);offset++}
        window.academySound.configure({enabled:false});
        window.academySound.play('win');
        const pcm=(await audio.startRendering()).getChannelData(0);
        for(let i=0;i<keys.length;i++){
          const frame=pcm.subarray(i*24000,(i+1)*24000);
          if(!frame.every(v=>Number.isFinite(v)&&Math.abs(v)<1)||!frame.some(v=>Math.abs(v)>.001))throw Error(name+' '+keys[i]);
          n++;
        }
        if(pcm.subarray(keys.length*24000).some(v=>Math.abs(v)>.00001))throw Error('Mute failed');
        localStorage.removeItem('gm-sound-v1');
      }
      return n;
    },fs.readFileSync('sound.js','utf8'));
    assert.equal(count,231);console.log('PASS all 231 rendered audio cues and mute');
    await require("./guest291.cjs")(browser,390);
    await require("./onboarding217.cjs")(browser);
    await require("./learning244.cjs")(browser);
  }finally{server.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
