(() => {
  const nav = document.getElementById("nav"),
    choice = document.getElementById("navChoice");
  for (const b of nav.querySelectorAll("button")) {
    let o = document.createElement("option");
    o.value = b.dataset.page;
    o.textContent = b.textContent;
    choice.append(o);
  }
  const menuLabel=new Option("All tools","",true,true);
  menuLabel.disabled=true;
  choice.prepend(menuLabel);
  choice.setAttribute("aria-label","All academy tools");
  choice.onchange = () =>
    nav.querySelector('[data-page="' + choice.value + '"]').click();
  new MutationObserver(() => {
    let b = nav.querySelector(".active");
    if (b) choice.value = ["home","online","watch","players","paths","hall","account"].includes(b.dataset.page)?"":b.dataset.page;
    else choice.selectedIndex = -1;
  }).observe(nav, {
    subtree: true,
    attributes: true,
    attributeFilter: ["class"],
  });
  let tools = document.createElement("div");
  tools.className = "beta-tools";
  let theme = document.createElement("button");
  function set(v) {
    document.body.dataset.ui = v;
    theme.textContent = v === "light" ? "Dark mode" : "Light mode";
    try {
      localStorage.setItem("gm-ui-mode", v);
    } catch {}
  }
  let v = "dark";
  try {
    v = localStorage.getItem("gm-ui-mode") || v;
  } catch {}
  set(v);
  theme.onclick = () =>
    set(document.body.dataset.ui === "light" ? "dark" : "light");
  let deferredInstall;
  const install = document.createElement("button");
  const homeInstall = document.createElement("button");
  const installed = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  function refreshInstall() {
    for (const b of [install, homeInstall]) {
      b.textContent = "Install App";
      b.hidden = installed();
      if (b === homeInstall) b.style.display = installed() ? "none" : "block";
    }
  }
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    deferredInstall = event;
    refreshInstall();
  });
  window.addEventListener("appinstalled", () => {
    deferredInstall = null;
    for (const b of [install, homeInstall]) b.hidden = true;
    homeInstall.style.display = "none";
  });
  async function installApp() {
    if (deferredInstall) {
      const prompt = deferredInstall;
      deferredInstall = null;
      try { await prompt.prompt(); await prompt.userChoice; return; } catch {}
    }
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const dialog = document.createElement("dialog");
    Object.assign(dialog.style,{width:"min(90vw,420px)",maxWidth:"90vw",padding:"24px",border:"1px solid #b99257",borderRadius:"16px",background:"#201329",color:"#fff5e6",boxSizing:"border-box"});
    const heading=document.createElement("h2"); heading.textContent="Install Grandmaster Academy";
    heading.id="installTitle";
    dialog.setAttribute("aria-labelledby",heading.id);
    const intro=document.createElement("p"); intro.textContent="Free access from your home screen.";
    const steps=document.createElement("ol");
    for(const step of ios ? ["Open this website in Safari.","Tap the Share button (square with an upward arrow).","Choose Add to Home Screen. If needed, scroll down or tap More.","Tap Add to finish."] : ["Open your browser menu.","Choose Install app or Add to Home screen, if available.","Confirm installation."]){
      const li=document.createElement("li");li.textContent=step;li.style.marginBottom="12px";steps.append(li);
    }
    const close=document.createElement("button");close.textContent="Got it";close.style.cssText="width:100%;min-height:44px;background:#e9c37e;color:#201329;font-weight:700;border-radius:10px";
    close.onclick=()=>dialog.close();
    dialog.append(heading,intro,steps,close);document.body.append(dialog);
    dialog.addEventListener("close",()=>dialog.remove(),{once:true});
    if (typeof dialog.showModal === "function") dialog.showModal();
    else {
      dialog.remove();
      alert([...steps.children].map(step=>step.textContent).join("\n"));
    }
  }
  install.onclick = homeInstall.onclick = installApp;
  homeInstall.className = "royal-install";
  const installBar = document.createElement("div");
  installBar.className = "academy-install-bar";
  const brand = document.createElement("strong"); brand.textContent = " Grandmaster Academy"; const emblem=new Image(); emblem.src="assets/192.png"; emblem.className="gmMark"; emblem.alt=""; brand.prepend(emblem);
  installBar.append(brand, homeInstall);
  document.body.prepend(installBar);
  Object.assign(installBar.style,{display:"flex",alignItems:"center",justifyContent:"space-between",gap:"8px",padding:"8px 12px",borderBottom:"1px solid #8b6c39"});
  Object.assign(homeInstall.style, {display:"block", margin:"0", minHeight:"44px", padding:"10px 14px", background:"#e9c37e", color:"#201329", fontWeight:"700", borderRadius:"10px"});
  homeInstall.style.setProperty("display", installed() ? "none" : "block");
  refreshInstall();
  tools.append(theme, install);
  document.getElementById('settings').append(tools);
  const toggle=document.createElement("button");
  toggle.className="royal-menu-toggle";toggle.type="button";toggle.setAttribute("aria-controls","nav");toggle.setAttribute("aria-expanded","false");toggle.textContent="☰  More tools";
  nav.before(toggle);
  const close=()=>{nav.classList.remove("royal-open");toggle.setAttribute("aria-expanded","false");};
  toggle.onclick=()=>{const open=nav.classList.toggle("royal-open");toggle.setAttribute("aria-expanded",String(open));};
  const icons={home:"♛",hall:"♔",online:"♞",watch:"◉",players:"♟",library:"♗",train:"♟",review:"↻",arena:"♜",tactics:"✦",course:"◇",catalog:"▤",settings:"⚙",coach:"♙",gameReview:"◎",paths:"▣",lab:"✧",book:"▥",progress:"★",account:"◉"};
  for(const b of nav.querySelectorAll("button[data-page]")){const icon=document.createElement("span");icon.className="royal-nav-icon";icon.setAttribute("aria-hidden","true");icon.textContent=icons[b.dataset.page]||"◇";b.prepend(icon);b.addEventListener("click",close);}
  const bottom=document.createElement("nav");bottom.className="royal-bottom";bottom.setAttribute("aria-label","Quick navigation");
  const destinations=[["home","Home","⌂"],["online","Play","♞"],["tactics","Puzzles","✦"],["paths","Learn","▤"],["more","More","☰"]];
  for(const [page,label,glyph] of destinations){const b=document.createElement("button");b.type="button";b.dataset.destination=page;const mark=document.createElement("span");mark.className="royal-bottom-icon";mark.setAttribute("aria-hidden","true");mark.textContent=glyph;b.append(mark,document.createTextNode(label));b.onclick=()=>{if(page==="more"){toggle.click();return;}nav.querySelector('[data-page="'+page+'"]').click();};bottom.append(b);}
  document.body.append(bottom);
  const sync=()=>{for(const b of bottom.querySelectorAll("button")){const active=nav.querySelector(".active")?.dataset.page===b.dataset.destination;b.classList.toggle("active",active);if(active)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");}};
  new MutationObserver(sync).observe(nav,{subtree:true,attributes:true,attributeFilter:["class"]});sync();
  document.addEventListener("keydown",e=>{if(e.key==="Escape" && nav.classList.contains("royal-open")){close();toggle.focus();}});
  const score=document.createElement("div");score.className="royal-score panel";score.innerHTML='<div><small>ACADEMY EXPERIENCE</small><strong id="royalXP">—</strong></div><div><small>TRAINING RANK</small><strong id="royalRank">—</strong></div><progress id="royalXPBar" max="100" value="0" aria-label="Experience toward next level"></progress><small id="royalLevel"></small>';
  document.getElementById("legacyHero").after(score);
  function refreshScore(){const data=window.academyScore?.();if(!data||!Number.isFinite(data.xp))return;document.getElementById("royalXP").textContent=data.xp.toLocaleString()+" XP";document.getElementById("royalRank").textContent=data.rank;document.getElementById("royalXPBar").value=data.xp%100;document.getElementById("royalLevel").textContent="Level "+(Math.floor(data.xp/100)+1)+" · "+(100-data.xp%100)+" XP to next level";}
  window.addEventListener("load",refreshScore);document.addEventListener("visibilitychange",refreshScore);document.addEventListener("click",()=>queueMicrotask(refreshScore));refreshScore();
})();
