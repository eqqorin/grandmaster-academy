// Public-only preferences. No coordinates, tokens, form values, or member content
// are ever passed to a translator. Bundled dictionaries work offline.
(() => {
  if(window.academyLocalProfile&&window.academyLocalProfile!=="guest")return;
  const en={
  "opening": "Openings",
  "coach": "Personal coach",
  "honors": "Academy Honors",
  "login": "Sign in",
  "language": "Language",
  "langNote": "Homepage and sign-in",
  "play": "Play chess.",
  "improve": "Get better.",
  "intro": "Find the move that changed your game. Try it again with your personal coach.",
  "join": "Create free account",
  "demo": "See how it works",
  "free": "100% free.",
  "ads": "No subscriptions. No advertisements.",
  "byrating": "Openings by rating",
  "save": "Can you save the game?",
  "lesson": "Find the turning point in a loss. Replay it against Stockfish and try to win or draw.",
  "review": "Game review",
  "comeback": "Comeback Challenge",
  "medals": "A medal for every milestone.",
  "medalIntro": "Choose a medal to see how to earn it.",
  "firstRule": "Win your first rated game.",
  "inside": "Inside the Academy",
  "arena": "Practice arena",
  "zoom": "Zoom in",
  "early": "Early members",
  "titles": "The first 1,000 verified players to complete a profile earn a permanent cosmetic title.",
  "required": "Sign in for online matches.",
  "back": "Back to the Academy",
  "email": "Email",
  "password": "Password",
  "google": "Continue with Google",
  "register": "Create account",
  "send": "Send recovery code",
  "verify": "Verify code",
  "forgot": "Forgot password?",
  "recovery": "Enter your email above and request a code. After verifying it, select Change password.",
  "code": "Code",
  "prev": "Previous move",
  "next": "Next move",
  "light": "Light mode",
  "dark": "Dark mode",
  "close": "Close",
  "find": "Search languages",
  "empty": "No matching languages",
  "pause": "Pause replay",
  "resume": "Play replay",
  "mate": "Checkmate",
  "white": "White",
  "black": "Black",
  "train": "Practice this opening",
  "blunder": "Blunder",
  "look": "White’s queen and bishop both attack f7.",
  "why": "The knight attacks the queen but allows checkmate in one move.",
  "end": "The bishop protects the queen on f7. Black has no escape.",
  "attack": "Two attackers, one defender.",
  "reason": "Only the king protects f7.",
  "defend": "Show the defense",
  "safe": "Qe7 protects f7.",
  "whySafe": "If White captures the pawn with check, your queen can take the attacking queen.",
  "continue": "Continue",
  "counter": "Na5 attacks the bishop.",
  "whyCounter": "Chase the bishop away from the diagonal. Your king is safe for now.",
  "restart": "Watch again",
  "recoverRule": "Solve five puzzles you previously missed.",
  "huntRule": "Win five rated games by checkmate.",
  "studyRule": "Master five course exercises.",
  "marathonRule": "Play ten rated games that last at least 40 moves.",
  "centuryRule": "Complete 100 rated games.",
  "fit": "Fit image",
  "new": "New here? Create a free account",
  "existing": "Already a member? Sign in",
  "auth": "Sign in or create a free account to play and train.",
  "start": "Create your free account to play and train.",
  "prompt": "Sign in to play and train.",
  "minimum": "Use at least 12 characters and confirm your email.",
  "minimum2": "New here? Use at least 12 characters and confirm your email.",
  "check": "Check your inbox and verify your email, then sign in below.",
  "firstName": "First victory",
  "recoverName": "Comeback Artist",
  "huntName": "Royal hunt",
  "studyName": "Dedicated Scholar",
  "marathonName": "Endurance",
  "centuryName": "Century",
  "founder": "Founding Member",
  "pioneer": "Academy Pioneer",
  "generation": "First Generation",
  "op0": "Italian Game",
  "op9": "Scandinavian Defense",
  "op2": "Scotch Game",
  "op8": "Caro-Kann Advance",
  "op1": "Ruy Lopez",
  "op17": "Nimzo-Indian Defense",
  "op21": "Réti Opening",
  "op6": "Sicilian Najdorf",
  "explore": "Explore the Academy",
  "puzzles": "Puzzles"
};
  const languages={"en": "English", "ar": "العربية", "bn": "বাংলা", "de": "Deutsch", "es": "Español", "fa": "فارسی", "fil": "Filipino", "fr": "Français", "he": "עברית", "hi": "हिन्दी", "id": "Bahasa Indonesia", "it": "Italiano", "ja": "日本語", "ko": "한국어", "nb": "Norsk bokmål", "nl": "Nederlands", "pl": "Polski", "pt-BR": "Português (Brasil)", "ru": "Русский", "sv": "Svenska", "tr": "Türkçe", "uk": "Українська", "vi": "Tiếng Việt", "zh-Hans": "简体中文", "zh-Hant": "繁體中文"};
  const template=document.getElementById("languageTemplate");
  const el=id=>document.getElementById(id)??template.content.getElementById(id);
  if(document.body.classList.contains("guestStudy90")){
    window.publicLocale90={t:k=>en[k]};
    return;
  }
  const picker=el("picker90"),list=el("languageList90"),input=el("find90"),msg=el("message90");
  const get=k=>{try{return localStorage.getItem("academy-public-"+k);}catch{return null;}};
  const save=(k,value)=>{try{localStorage.setItem("academy-public-"+k,value);}catch{}};
  let current="en",strings=en,request=0,loading;
  const t=k=>k==="returning"
    ? (current==="en"?"Already have an account? Sign in":strings.existing)
    : strings[k]||en[k];
  function label(b,k){
    b.dataset.label=k;b.title=t(k);b.setAttribute("aria-label",t(k));
  }
  function refresh(scope=document){
    for(const n of scope.querySelectorAll("[data-t]"))if(t(n.dataset.t))n.textContent=t(n.dataset.t);
    for(const n of scope.querySelectorAll("[data-label]"))label(n,n.dataset.label);
  }
  window.publicLocale90={t,label,refresh};
  // Auth writes these prompts after the document has loaded. Match a fixed set
  // of UI messages only. Never read an input, error payload, or email address.
  const prompts=['new','existing','auth','start','prompt','minimum','minimum2','check'];
  const watched=[];
  const last=new WeakMap();
  function update(n){
    const before=last.get(n);
    const key=before?.value===n.textContent?before.key:prompts.find(k=>en[k]===n.textContent);
    if(!key){last.delete(n);return;}
    const value=t(key);
    last.set(n,{value,key});
    if(n.textContent!==value)n.textContent=value;
  }
  const observer=new MutationObserver(records=>records.forEach(r=>update(r.target)));
  window.publicLocale90.bindAuth=auth=>{
    for(const id of ["switchAuth","registration81","authPrompt","cloudInfo"]){
      const prompt=auth.getElementById(id);
      watched.push(prompt);
      observer.observe(prompt,{childList:true});
    }
  };
  function theme(mode){
    document.body.dataset.publicTheme=mode;
    label(el("theme90"),mode==="dark"?"light":"dark");
    document.querySelector('meta[name="theme-color"]').content=mode==="dark"?"#121117":"#f8f7f4";
  }
  theme(get("theme")==="light"?"light":"dark");
  el("theme90").onclick=()=>{
    const v=document.body.dataset.publicTheme==="dark"?"light":"dark";
    theme(v);save("theme",v);
  };
  function apply(code,pack){
    current=code;strings=pack;
    document.documentElement.lang=code;
    document.documentElement.dir=/^(ar|fa|he|ps|sd|ug|ur|yi|ckb|dv)(-|$)/.test(code)?"rtl":"ltr";
    refresh();
    watched.forEach(update);
    input.placeholder=t("find");input.setAttribute("aria-label",t("find"));
    window.dispatchEvent(new Event('locale90'));
  }
  // The native Translator API extends the built-in list only when the device
  // reports support. Model downloads start only after the visitor selects a language.
  const extra=new Set();
  let operation;
  async function device(code){
    const {signal}=operation=new AbortController();
    const translator=await Translator.create({
      sourceLanguage:"en",targetLanguage:code,signal,
      monitor(m){
        m.addEventListener("downloadprogress",e=>{
          if(!signal.aborted)msg.textContent="↓ "+Math.round(e.loaded*100)+"%";
        });
      }
    });
    try{
      const pack={};
      for(const [k,v] of Object.entries(en)){
        if(signal.aborted||!picker.open)throw Error("closed");
        msg.textContent=languageName(code,code)+" · "+(Object.keys(pack).length+1)+" / "+Object.keys(en).length;
        pack[k]=await translator.translate(v);
      }
      return pack;
    }finally{translator.destroy();}
  }
  async function choose(code,restore=false){
    operation?.abort();
    operation=null;
    const ticket=++request;
    msg.textContent="";
    try{
      let pack=en;
      if(code!=="en"){
        list.setAttribute("aria-busy","true");
        if(extra.has(code)){
          msg.textContent="Translating on this device…";
          pack=await device(code);
        }else if(Object.hasOwn(languages,code)){
          loading??=fetch("./languages90.json?v=105").then(r=>{if(!r.ok)throw Error();return r.json();}).catch(e=>{loading=null;throw e;});
          pack=(await loading)[code];
        }else if(restore){
          const cached=JSON.parse(get("device")||"null");
          pack=cached?.code===code?cached.pack:null;
          if(pack)extra.add(code);
        }
        if(!pack||Object.keys(en).some(k=>typeof pack[k]!=="string"||!pack[k]))throw Error();
      }
      if(ticket!==request)return;
      apply(code,pack);
      if(extra.has(code)&&!restore)save("device",JSON.stringify({code,pack}));
      save("language",code);
      if(!restore)picker.close();
      else if(picker.open)render();
    }catch{
      if(ticket===request&&!restore)msg.textContent="Couldn’t load this language. Please try again.";
    }finally{if(ticket===request)list.removeAttribute("aria-busy");}
  }
  const names=new Map();
  function languageName(code,locale){
    const key=code+":"+locale;
    if(!names.has(key)){
      try{names.set(key,new Intl.DisplayNames([locale],{type:"language"}).of(code)||code);}
      catch{names.set(key,code);}
    }
    return names.get(key);
  }
  const clean=x=>x.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  function render(){
    const q=clean(input.value.trim()),frag=document.createDocumentFragment();
    const byName=(a,b)=>languageName(a,current).localeCompare(languageName(b,current));
    const local=Object.keys(languages).sort(byName);
    for(const code of [...local,...[...extra].sort(byName)]){
      const name=languages[code]||languageName(code,code);
      if(q&&!clean([code,name,languageName(code,"en"),languageName(code,current)].join(" ")).includes(q))continue;
      const b=document.createElement("button");
      b.lang=code;b.dir="auto";b.dataset.locale=code;
      b.textContent=name;
      b.setAttribute("aria-pressed",String(code===current));
      if(extra.has(code)){
        b.title="On-device translation. Your browser may download a language pack.";
        if(code!==current)b.append(" ↓");
      }
      b.onclick=()=>choose(code);
      frag.append(b);
    }
    list.replaceChildren(frag);
    if(!list.hasAttribute("aria-busy"))msg.textContent=list.children.length?"":t("empty");
  }
  let discovered;
  // Scan common language codes only on demand. A visitor can also search for
  // another language or script by entering its BCP 47 tag.
  const checked=new Set(Object.keys(languages));
  async function support(code){
    if(!window.Translator?.availability||checked.has(code))return;
    checked.add(code);
    try{
      const state=await Translator.availability({sourceLanguage:"en",targetLanguage:code});
      if(["available","downloadable","downloading"].includes(state))extra.add(code);
    }catch{}
  }
  async function discover(){
    if(!window.Translator?.availability)return;
    const candidates="aa ab ace ach ada ady ae aeb af afh agq ain ak akk akz ale aln alt am an ang ann anp apw ar arc arn aro arp arq ars arw ary arz as asa ase ast atj av avk awa ay az ba bal ban bar bas bax bbc bbj be bej bem bew bez bfd bfq bg bgc bgn bho bi bik bin bjn bkm bla blo blt bm bn bo bpy bqi br bra brh brx bs bss bua bug bum byn byv ca cad car cay cch ccp ce ceb cgg ch chb chg chk chm chn cho chp chr chy cic ckb clc co cop cps cr crg crh crj crk crl crm crr crs cs csb csw cu cv cy da dak dar dav de del den dgr din dje doi dsb dtp dua dum dv dyo dyu dz dzg ebu ee efi egl egy eka el elx en enm eo es esu et eu ewo ext fa fan fat ff fi fil fit fj fo fon fr frc frm fro frp frr frs fur fy ga gaa gag gan gay gba gbz gd gez gil gl glk gmh gn goh gon gor got grb grc gsw gu guc gur guz gv gwi ha hai hak haw hax he hi hif hil hit hmn hnj ho hr hsb hsn ht hu hup hur hy hz ia iba ibb id ie ig ii ik ikt ilo inh io is it iu izh ja jam jbo jgo jmc jpr jrb jut jv ka kaa kab kac kaj kam kaw kbd kbl kcg kde kea kek ken kfo kg kgp kha kho khq khw ki kiu kj kk kkj kl kln km kmb kn ko koi kok kos kpe kr krc kri krj krl kru ks ksb ksf ksh ku kum kut kv kw kwk kxv ky la lad lag lah lam lb lez lfn lg li lij lil liv lkt lld lmo ln lo lol lou loz lrc lsm lt ltg lu lua lui lun luo lus luy lv lzh lzz mad maf mag mai mak man mas mde mdf mdr men mer mfe mg mga mgh mgo mh mi mic mid min mk ml mn mnc mni moe moh mos mr mrj ms mt mua mus mwl mwr mwv my mye myv mzn na nan nap naq nb nd nds ne new ng nia niu njo nl nmg nn nnh nnp no nog non nov nqo nr nso nus nv nwc ny nym nyn nyo nzi oc oj ojb ojc ojs ojw oka om or os osa ota pa pag pal pam pap pau pcd pcm pdc pdt peo pfl phn pi pis pl pms pnt pon pqm prg pro ps pt pt-BR pt-PT qu quc qug raj rap rar rej rgn rhg rif rm rn ro rof rom rtm ru rue rug rup rw rwk sa sad sah sam saq sas sat saz sba sbp sc scn sco sd sdc sdh se see seh sei sel ses sg sga sgs sh shi shn shu si sid sjd sje sju sk sl slh sli sly sm sma smj smn sms sn snk so sog sq sr srn srr ss ssy st stq str su suk sus sux sv sw swb syc syr szl ta tce tcy te tem teo ter tet tg tgx th tht ti tig tiv tk tkl tkr tl tlh tli tly tmh tn to tog tok tpi tr tru trv trw ts tsd tsi tt ttm ttt tum tvl tw twq ty tyv tzm udm ug uga uk umb ur uz vai ve vec vep vi vls vmf vmw vo vot vro vun wa wae wal war was wbp wo wuu xal xh xmf xnr xog yao yap yav ybb yi yo yrl yue za zap zbl zea zen zgh zh zh-Hans zh-Hant zu zun zza".split(" ");
    for(let i=0;i<candidates.length;i+=10){
      await Promise.all(candidates.slice(i,i+10).map(support));
    }
    if(picker.open&&extra.size&&!list.contains(document.activeElement))render();
  }
  el("language90").onclick=()=>{
    template.after(picker);refresh(picker);input.value="";render();picker.showModal();list.scrollTop=0;
    discovered??=discover();
  };
  picker.onclose=()=>{if(picker.open)return;template.content.append(picker);operation?.abort();request++;list.removeAttribute("aria-busy");};
  picker.onclick=e=>{if(e.target===picker){const b=picker.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)picker.close();}};
  el("dismiss90").onclick=()=>picker.close();
  input.oninput=async()=>{
    render();
    const q=input.value.trim();
    if(!/^[a-z]{2,3}(-[a-z0-9]{2,8}){0,2}$/i.test(q))return;
    try{
      const code=Intl.getCanonicalLocales(q)[0];
      if(!checked.has(code)){
        await support(code);
        if(picker.open&&extra.has(code))render();
      }
    }catch{}
  };
  input.onkeydown=e=>{if(e.key==="Enter"&&list.childElementCount===1)list.firstElementChild.click();};
  const stored=get("language");
  apply("en",en);
  if(stored&&stored!=="en"&&/^[a-z]{2,3}(-[a-zA-Z0-9]{2,8}){0,2}$/.test(stored))choose(stored,true);
})();
