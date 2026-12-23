// Stable IDs are stored with the account. Each swatch pairs a bright ink
// for the dark theme with a deeper shade of the same hue for light panels.
const colors=[
  ["Crown gold","ffda93","865200"],["Sunlight","ffeb61","756000"],["Lemon","faffaa","585f00"],
  ["Amber","ffbf39","935200"],["Honey","ffc479","935018"],["Bronze","eeb084","854528"],
  ["Peach","ffcaac","a13d10"],["Tangerine","ffa455","a33a00"],["Flame","ff9757","aa320b"],
  ["Coral","ff9785","af3328"],["Poppy","ff8585","bd222d"],["Ruby","ff7995","b91548"],

  ["Blush","ffb6c5","a13c5b"],["Rose","ff91b2","b91e60"],["Pink","ff86d0","ad186e"],
  ["Orchid","ff9fec","9b217f"],["Sakura","ffd3ef","8b4477"],["Fuchsia","ef89ff","9216a7"],
  ["Lilac","ebb6ff","833e9b"],["Amethyst","d79aff","8624b7"],["Iris","c3a2ff","6f35bc"],
  ["Lavender","d8caff","61458e"],["Periwinkle","afacff","4c3ed3"],["Moonstone","c9d4ff","4c568d"],

  ["Sapphire","91aaff","3849bd"],["Bluebell","81b6ff","2658bd"],["Glacier","afd7ff","345a8a"],
  ["Azure","66c4ff","005ea6"],["Sky","8fddff","04679a"],["Ice","d0f6ff","33657b"],
  ["Lagoon","52ddff","006489"],["Cyan","55f3ff","00697a"],["Aqua","51f0e6","006864"],
  ["Sea glass","b1ffef","26695f"],["Turquoise","4ee6c4","026a52"],["Jade","48dca2","036340"],

  ["Mint","9bffd0","2f714b"],["Emerald","57e888","136b31"],["Fern","92e77e","306924"],
  ["Lime","b6f75d","496600"],["Pear","d5ef8c","58631d"],["Sage","c5d9b4","546849"],
  ["Ivory","fff2d4","745435"],["Champagne","ead0bf","7d5040"],["Platinum","dae4ed","485c70"],
  ["Steel","aabad1","405272"],["Silver","c3c5d1","55576a"],["Pearl","ffffff","353245"]
];
const fonts=["Classic","Regal","Script","Neon","Arcade","Crest"];
function clean(style){
  const valid=(n,choices)=>Number.isInteger(n)&&n>=0&&n<choices.length?n:0;
  return {color:valid(style?.color,colors),font:valid(style?.font,fonts)};
}
const equal=(a,b)=>a.color===b.color&&a.font===b.font;
function ink(el,n){
  el.style.setProperty("--nightInk123","#"+colors[n][1]);
  el.style.setProperty("--dayInk123","#"+colors[n][2]);
}
export function styleTitle123(element,style){
  if(!element)return;
  const {color,font}=clean(style);
  element.classList.add("titleLook123");
  element.dataset.titleFont123=font;
  element.dataset.titleColor123=color;
  ink(element,color);
  return element;
}
function add(parent,tag,cls="",text=""){
  const el=document.createElement(tag);
  el.className=cls;el.textContent=text;
  if(tag==="button")el.type="button";
  parent.append(el);
  return el;
}

export function mountTitles123(panel,data,save){
  let record=data,saved=clean(data.style),draft=saved,busy=false,saving=false,owner=0;
  const studio=add(panel,"details");studio.id="titleStudio123";
  const summary=add(studio,"summary");
  add(summary,"strong","","Title style");
  const summaryTitle=add(summary,"span","summaryTitle123");
  add(summary,"span","edit123","Edit").setAttribute("aria-hidden","true");
  const tools=add(studio,"div","styleTools123");
  const stage=add(tools,"div","stage123");
  const sample=add(stage,"span");sample.id="titlePreview123";
  const note=add(stage,"small");
  const pickers={};
  function picker(key,label,choices){
    const line=add(tools,"div","pickerHead123");
    add(line,"strong","",label);
    const value=add(line,"span");
    const row=add(tools,"div",key+"Options123");
    row.setAttribute("role","radiogroup");
    row.setAttribute("aria-label",label);
    const buttons=choices.map((choice,index)=>{
      const name=key==="color"?choice[0]:choice;
      const b=add(row,"button");
      b.setAttribute("role","radio");
      b.setAttribute("aria-label",name);
      b.dataset[key+"123"]=index;
      if(key==="font")styleTitle123(add(b,"span","",name),{font:index,color:draft.color});
      else{b.title=name;ink(b,index);}
      b.onclick=()=>{
        if(saving||busy||draft[key]===index)return;
        draft={...draft,[key]:index};
        render();
      };
      return b;
    });
    // One tab stop per group. Across a resize, arrows still follow visible rows.
    row.onkeydown=event=>{
      if(saving||busy||event.altKey||event.ctrlKey||event.metaKey)return;
      const i=buttons.indexOf(event.target);
      if(i<0)return;
      const columns=getComputedStyle(row).gridTemplateColumns.split(" ").length;
      const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns,
        Home:-i,End:buttons.length-i-1}[event.key];
      if(step===undefined)return;
      event.preventDefault();
      const next=buttons[(i+step+buttons.length)%buttons.length];
      next.click();next.focus();
    };
    pickers[key]={value,buttons};
  }
  picker("font","Lettering",fonts);
  picker("color","Color · 48 shades",colors);
  const actions=add(tools,"div","styleActions123");
  const status=add(actions,"span");status.setAttribute("role","status");
  const revert=add(actions,"button","","Reset");
  revert.title="Restore Classic lettering and Crown gold";
  const apply=add(actions,"button","","Save style");apply.id="saveTitle123";
  revert.onclick=()=>{draft=clean();render();};
  apply.onclick=async()=>{
    if(busy||saving||equal(saved,draft))return;
    const request=owner,style={...draft},previous=saved;
    saving=true;render("Saving…");
    let ok=false;
    try{ok=await save(style);}catch{/* Leave the draft open for retry. */}
    if(request!==owner)return;
    saving=false;
    if(ok){
      // A synchronous refresh may already have supplied the server's choices.
      if(equal(previous,saved))saved=style;
      draft=saved;
    }
    render(ok?"Style saved.":"Couldn’t save. Try again.");
    // A disabled Save button loses keyboard focus. Restore it only if the
    // player hasn't already moved on to another control while waiting.
    if(studio.isConnected&&studio.open&&document.activeElement===document.body){
      (ok?pickers.color.buttons[draft.color]:apply).focus({preventScroll:true});
    }
  };
  function render(message){
    const selected=record.items?.find(i=>i.id===record.title)?.name ||
      (globalThis.academyViews ?? document).getElementById("title82")?.textContent || (globalThis.academyViews ?? document).getElementById("myTitle86")?.textContent ||
      (globalThis.academyViews ?? document).querySelector("#myTitle86 + .playtestAward104")?.textContent;
    const title=selected||"Royal Knight";
    if(sample.textContent!==title)sample.textContent=title;
    if(summaryTitle.textContent!==(selected||"Preview"))summaryTitle.textContent=selected||"Preview";
    styleTitle123(sample,draft);
    styleTitle123(summaryTitle,saved);
    note.textContent=selected?"Applies to all your profile titles":"Sample only · Equip a title in Achievements";
    const locked=busy||saving;
    studio.setAttribute("aria-busy",String(locked));
    for(const [key,{value,buttons}] of Object.entries(pickers)){
      value.textContent=key==="color"?colors[draft.color][0]:fonts[draft.font];
      buttons.forEach((button,i)=>{
        const checked=draft[key]===i;
        if(button.disabled!==locked)button.disabled=locked;
        if(button.getAttribute("aria-checked")!==String(checked)){
          button.tabIndex=checked?0:-1;
          button.setAttribute("aria-checked",String(checked));
        }
        if(key==="font"&&button.firstElementChild.dataset.titleColor123!==String(draft.color)){
          styleTitle123(button.firstElementChild,{font:i,color:draft.color});
        }
      });
    }
    revert.disabled=locked||equal(draft,clean());
    apply.disabled=locked||equal(draft,saved);
    status.textContent=message??(saving?"Saving…":!equal(saved,draft)?"Unsaved changes":"");
  }
  function refresh(next,waiting=false){
    const style=clean(next.style),changed=record.handle!==next.handle;
    if(changed){owner++;saving=false;studio.open=false;}
    if(changed||equal(draft,saved))draft=style;
    record=next;saved=style;busy=!!waiting;
    render();
  }
  render();
  return refresh;
}
