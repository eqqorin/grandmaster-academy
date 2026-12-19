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
    if (b) choice.value = ["home","online","paths","hall","account"].includes(b.dataset.page)?"":b.dataset.page;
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
    alert(ios ? "Open in Safari, tap Share, choose Add to Home Screen, then tap Add." : "Open your browser menu and choose Install app or Add to Home screen, if available.");
  }
  install.onclick = homeInstall.onclick = installApp;
  homeInstall.className = "royal-install";
  document.body.prepend(homeInstall);
  Object.assign(homeInstall.style, {display:"block", margin:"12px auto", minHeight:"44px", padding:"10px 24px", background:"#e9c37e", color:"#201329", fontWeight:"700", borderRadius:"10px"});
  homeInstall.style.setProperty("display", installed() ? "none" : "block");
  refreshInstall();
  tools.append(theme, install);
  document.getElementById('settings').append(tools);
  const toggle=document.createElement("button");
  toggle.className="royal-menu-toggle";toggle.type="button";toggle.setAttribute("aria-controls","nav");toggle.setAttribute("aria-expanded","false");toggle.textContent="☰  Academy menu";
  nav.before(toggle);
  const close=()=>{nav.classList.remove("royal-open");toggle.setAttribute("aria-expanded","false");};
  toggle.onclick=()=>{const open=nav.classList.toggle("royal-open");toggle.setAttribute("aria-expanded",String(open));};
  const icons={home:"♛",hall:"♔",online:"♞",library:"♗",train:"♟",review:"↻",arena:"♜",tactics:"✦",course:"◇",catalog:"▤",settings:"⚙",coach:"♙",gameReview:"◎",paths:"▣",lab:"✧",book:"▥",progress:"★",account:"◉"};
  for(const b of nav.querySelectorAll("button[data-page]")){const icon=document.createElement("span");icon.className="royal-nav-icon";icon.setAttribute("aria-hidden","true");icon.textContent=icons[b.dataset.page]||"◇";b.prepend(icon);b.addEventListener("click",close);}
  const bottom=document.createElement("nav");bottom.className="royal-bottom";bottom.setAttribute("aria-label","Quick navigation");
  const destinations=[["home","Home","♛"],["online","Play","♞"],["paths","Learn","♜"],["hall","Rank","♔"],["account","Profile","♙"]];
  for(const [page,label,glyph] of destinations){const b=document.createElement("button");b.type="button";b.dataset.destination=page;const mark=document.createElement("span");mark.className="royal-bottom-icon";mark.setAttribute("aria-hidden","true");mark.textContent=glyph;b.append(mark,document.createTextNode(label));b.onclick=()=>nav.querySelector('[data-page="'+page+'"]').click();bottom.append(b);}
  document.body.append(bottom);
  const sync=()=>{for(const b of bottom.querySelectorAll("button")){const active=nav.querySelector(".active")?.dataset.page===b.dataset.destination;b.classList.toggle("active",active);if(active)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");}};
  new MutationObserver(sync).observe(nav,{subtree:true,attributes:true,attributeFilter:["class"]});sync();
  document.addEventListener("keydown",e=>{if(e.key==="Escape")close();});
  const score=document.createElement("div");score.className="royal-score panel";score.innerHTML='<div><small>ACADEMY EXPERIENCE</small><strong id="royalXP">—</strong></div><div><small>TRAINING RANK</small><strong id="royalRank">—</strong></div><progress id="royalXPBar" max="100" value="0" aria-label="Experience toward next level"></progress><small id="royalLevel"></small>';
  document.getElementById("legacyHero").after(score);
  function refreshScore(){const data=window.academyScore?.();if(!data||!Number.isFinite(data.xp))return;document.getElementById("royalXP").textContent=data.xp.toLocaleString()+" XP";document.getElementById("royalRank").textContent=data.rank;document.getElementById("royalXPBar").value=data.xp%100;document.getElementById("royalLevel").textContent="Level "+(Math.floor(data.xp/100)+1)+" · "+(100-data.xp%100)+" XP to next level";}
  window.addEventListener("load",refreshScore);document.addEventListener("visibilitychange",refreshScore);nav.addEventListener("click",()=>queueMicrotask(refreshScore));document.addEventListener("click",()=>queueMicrotask(refreshScore));refreshScore();
})();
