import {button,put} from './charts.mjs';

export const cast=[
  {name:'Atlas',style:'Patient mentor',voice:'Warm',rate:.93,pitch:.88,preview:'Take your time. Which piece would you improve first?'},
  {name:'Nova',style:'Direct strategist',voice:'Crisp',rate:1.06,pitch:1.06,preview:'Start with the strongest reply. Then choose your move.'},
  {name:'Pixel',style:'Precise analyst',voice:'Bright',rate:1,pitch:1.28,preview:'Compare both lines. Check the material balance at the end.'},
  {name:'Ember',style:'Playful challenger',voice:'Lively',rate:1.12,pitch:1.14,preview:'Ready for a challenge? Find the hidden threat.'}
];
const skin=['#ffd6ac','#e7a471','#ac6341','#754333','#4f302a'];
const hair=['#30202a','#8b4024','#efbb58','#e6e5de','#6551b6'];
const color=['#237873','#536ac2','#9a4b80','#bc5532','#7353a4'];
const choices={
  tone:['Fair','Honey','Bronze','Chestnut','Umber'],
  hair:['Midnight','Auburn','Honey','Silver','Violet'],
  cut:['Swept','Curls','Bob','Shaved'],
  accessory:['Glasses','Crown','Headset','None'],
  color:['Jade','Blue','Rose','Ember','Violet']
};
const defaults={portrait:0,style:0,voice:0,name:'',speaker:'',tone:1,hair:0,cut:0,accessory:0,color:0};
export function profile(input){
  const prefs={...defaults};
  for(const [k,v] of Object.entries(input||{})){
    if(k==='name'||k==='speaker'){
      if(typeof v==='string')prefs[k]=v.trim().slice(0,k==='name'?24:256);
    }else if(Number.isInteger(v)&&v>=0&&v<(choices[k]?.length??(k==='portrait'?5:4))&&Object.hasOwn(prefs,k)){
      prefs[k]=v;
    }
  }
  return prefs;
}

export function avatar(el,p){
  el.className='cf-face';
  el.dataset.portrait=p.portrait;
  el.setAttribute('aria-hidden','true');
  el.replaceChildren();
  if(p.portrait!==4)return;
  // Every attribute here comes from the fixed palettes above. The display
  // name is rendered separately as plain text.
  const c=color[p.color],h=hair[p.hair],s=skin[p.tone];
  const haircuts=[
    '<path d="M22 51Q10 12 44 16L69 10 66 17Q90 21 78 50L70 34Q58 42 39 38L48 31Q33 34 22 51"/>',
    '<circle cx="26" cy="34" r="12"/><circle cx="37" cy="25" r="13"/><circle cx="50" cy="22" r="14"/><circle cx="64" cy="26" r="12"/><circle cx="74" cy="35" r="11"/>',
    '<path d="M17 62Q7 15 48 15Q90 11 83 64L73 50 68 36Q53 31 49 26Q44 39 28 40L26 50Z"/>',''
  ];
  const accessories=[
    '<g fill="none" stroke="#251f32" stroke-width="2.4"><circle cx="38" cy="52" r="10"/><circle cx="62" cy="52" r="10"/><path d="M48 51Q50 49 52 51"/></g>',
    '<path fill="#ffd56a" stroke="#ad652c" d="M34 30L30 13 42 21 50 7 58 21 70 13 66 30Z"/><path fill="#b3542c" d="M46 23L50 17 54 23 50 27Z"/>',
    '<path fill="none" stroke="#262236" stroke-width="4" d="M17 51Q17 15 50 15T83 51M84 55Q83 73 60 70"/><g fill="#ffcd75"><rect x="12" y="44" width="12" height="20" rx="5"/><rect x="76" y="44" width="12" height="20" rx="5"/></g>',''
  ];
  el.innerHTML=`<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="${c}"/>
    <circle cx="50" cy="68" r="49" fill="#fff" opacity=".14"/>
    ${p.cut===2?'<rect x="15" y="37" width="70" height="45" rx="12" fill="'+h+'"/>':''}
    <path d="M10 105Q17 78 50 78T90 105" fill="#1b2031"/>
    <path d="M31 81L50 98 69 81" fill="${c}" stroke="#ffdc93" stroke-width="3"/>
    <g fill="${s}"><rect x="41" y="69" width="18" height="18" rx="6"/>
    <circle cx="23" cy="55" r="7"/><circle cx="77" cy="55" r="7"/>
    <rect x="22" y="20" width="56" height="59" rx="27"/></g>
    <g fill="${h}">${haircuts[p.cut]}<path d="M31 46Q37 39 44 45Q37 44 31 46M56 45Q63 39 69 46Q63 44 56 45"/></g>
    <g fill="#201824"><ellipse cx="38" cy="52" rx="3" ry="4"/><ellipse cx="62" cy="52" rx="3" ry="4"/></g>
    <path d="M42 65Q50 68 58 65Q50 77 42 65" fill="#fff"/>${accessories[p.accessory]}</svg>`;
}

export function availableVoices(synth){
  try{return synth?.getVoices().filter(v=>/^en(?:[-_]|$)/i.test(v.lang))||[]}catch{return []}
}
export function tune(speech,p,synth){
  const voices=availableVoices(synth);
  const selected=voices.find(v=>v.voiceURI===p.speaker);
  const local=voices.filter(v=>v.localService);
  const voice=selected||local[p.voice%local.length];
  if(voice)speech.voice=voice;
  speech.lang=voice?.lang||'en-US';
  speech.pitch=cast[p.voice].pitch;
  speech.rate=cast[p.voice].rate;
}

export function createEditor({get,save,synth,speak,stop}) {
  const dialog=put(document.body,'dialog',null,'cf-editor');
  dialog.setAttribute('aria-label','Customize coach');
  const head=put(dialog,'div',null,'cf-flex');
  put(head,'strong','Choose your coach');
  button(head,'Close',()=>dialog.close());
  const picker=put(dialog,'div',null,'cf-picker');
  let draft;
  const picks=[...cast,{name:'Create'}].map(({name},i)=>{
    const b=button(picker,'',()=>{
      draft.portrait=i;
      if(i<4)Object.assign(draft,{style:i,voice:i,speaker:''});
      draw();
    });
    avatar(put(b,'span'),{...defaults,portrait:i});
    put(b,'span',name);
    return b;
  });
  const custom=put(dialog,'div',null,'cf-custom');
  const face=put(custom,'span');
  const nameLabel=put(custom,'label','Avatar name');
  const name=put(nameLabel,'input');
  name.maxLength=24;name.placeholder='Your coach';name.autocomplete='off';
  name.oninput=()=>{draft.name=name.value};
  const options=put(custom,'div',null,'cf-options');
  const controls={};
  function field(parent,key,title,items) {
    const el=put(put(parent,'label',title),'select');
    controls[key]=el;
    items.forEach((s,i)=>el.add(new Option(s,i)));
    el.onchange=()=>{draft[key]=+el.value;draw()};
  }
  const titles=['Skin tone','Hair color','Hairstyle','Accessory','Background'];
  Object.entries(choices).forEach(([key,items],i)=>field(options,key,titles[i],items));
  const settings=put(dialog,'div',null,'cf-options');
  field(settings,'style','Personality',cast.map(c=>c.style));
  field(settings,'voice','Voice style',cast.map(c=>c.voice));
  const speaker=put(put(dialog,'label','English voice'),'select');
  speaker.onchange=()=>{draft.speaker=speaker.value};
  const explain=put(dialog,'small');
  const message=put(dialog,'small');
  message.setAttribute('role','status');
  const foot=put(dialog,'div',null,'cf-flex');
  const preview=button(foot,'Preview voice',()=>speak(cast[draft.style].preview,draft,message));
  button(foot,'Use coach',()=>{save(profile(draft));dialog.close()},'cf-primary');
  function voices(){
    if(!draft)return;
    const list=availableVoices(synth);
    speaker.replaceChildren(new Option('Automatic',''));
    for(const v of list)speaker.add(new Option(v.name+' · '+v.lang+(v.localService?'':' · online'),v.voiceURI));
    speaker.value=list.some(v=>v.voiceURI===draft.speaker)?draft.speaker:'';
    speaker.disabled=!list.length;
    preview.disabled=!synth;
    explain.textContent=(synth?'Voices depend on your device. ':'Voice playback is unavailable here. ')+'Preferences stay in this browser.';
  }
  function draw(){
    stop();
    message.textContent='';
    picks.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===draft.portrait)));
    custom.hidden=draft.portrait!==4;
    avatar(face,draft);
    avatar(picks[4].firstElementChild,{...draft,portrait:4});
    for(const [key,el] of Object.entries(controls))el.value=String(draft[key]);
    voices();
  }
  synth?.addEventListener?.('voiceschanged',voices);
  dialog.onclose=()=>{stop();draft=null};
  return {
    open(){draft={...get()};name.value=draft.name;draw();dialog.showModal();dialog.scrollTop=0},
    close(){if(dialog.open)dialog.close()},
    destroy(){synth?.removeEventListener?.('voiceschanged',voices);dialog.remove()}
  };
}
