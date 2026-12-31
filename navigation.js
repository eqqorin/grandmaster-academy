(() => {
  // A live board supersedes the entry URL (Account, friend link, etc.).
  // On refresh Home checks this tab's gm-live84 id against the signed-in
  // lobby before reading the board. Never put an id or invite in history.
  function liveRoute326() {
    if (location.search || location.hash) {
      history.replaceState(history.state, "", location.pathname);
    }
  }
  window.addEventListener("liveStart", liveRoute326);
  // Direct online boot can mount the board before navigation loads.
  if (window.inMatch) liveRoute326();

  const nav = (globalThis.academyViews ?? document).getElementById("nav");
  const byId=id=>window.academyViews.getElementById(id);
  const groups = [
    ["Play", ["online","watch","crownforge","friend","custom","variants","circle","chessClock"]],
    ["Learn", ["paths","library","catalog","book","study","explorer","guided","train","endings","creator"]],
    ["Train", ["lab","rush","review","arena","course","coach","dailyPuzzle","dailyComeback","dailyThree","double97","guessElo","vision"]],
    ["Compete & Analyze", ["gameReview","leaders221","players","analysisBoard","journal84","importGame","editor","scanner","activity66"]]
  ];
  // A shortcut is a familiar destination, never a stored board or account action.
  const first349={
    Play:["online","Find a game"],Learn:["paths","Start here"],Train:["dailyPuzzle","Try a puzzle"],
    "Compete & Analyze":["gameReview","Review a game"]
  };
  const remember349=new Set(["watch","paths","library","study","book","lab","coach","course","arena","gameReview","journal84","analysisBoard"]);
  const recentKey349=group=>"gm-recent349:"+window.academyLocalProfile+":"+group;
  function shortcut349(group,ids){
    try{
      const last=sessionStorage.getItem(recentKey349(group));
      if(remember349.has(last)&&ids.includes(last)&&last!==window.academyViews.current)
        return [last,"Last visited"];
    }catch{ /* Default to the first activity. */ }
    return first349[group];
  }
  const utilityIds=["settings","support"];
  const labels={
    friend:"Friend Challenge", paths:"Courses · Academy Climb", review:"Daily Reviews", online:"Play Online", crownforge:"Play Crownforge", custom:"Custom Match", variants:"Variants",
    arena:"Practice Arena", rush:"Tactics Trial", dailyPuzzle:"Daily Puzzle", dailyComeback:"Daily Comeback",
    library:"Opening Academy", catalog:"Opening Catalog", explorer:"Opening Explorer", book:"My Repertoire",
    study:"Study Library", course:"Study Plan", coach:"My Coach", guided:"Guided Game", vision:"Vision Trainer",
    analysisBoard:"Analysis Board", gameReview:"Game Review", editor:"Board Editor",
    scanner:"Scan a Board", endings:"Endgame Tablebase", chessClock:"Chess Clock",
    leaders221:"Leaderboards", journal84:"My Games"
  };
  const commands={
    friend:()=>{
      page("online");
      byId("alternatives214").open=true;
      byId("invite").scrollIntoView({block:"center"});
      byId("invite").focus({preventScroll:true});
    },
    crownforge:()=>byId("galleryAI").click(),
    guided:()=>{byId("learnPlay").click();page("arena");},
    dailyComeback:()=>location.assign("/comeback/daily/"),
    dailyPuzzle:()=>location.assign("./puzzle/"),
    leaders221:()=>{
      page("online");
      byId("results214").open=true;
      byId("period").focus({preventScroll:true});
      byId("period").closest("article").scrollIntoView({block:"start"});
    }
  };
  for(const [id,label] of Object.entries(labels)){
    let button=nav.querySelector('[data-page="'+id+'"]');
    if(!button){
      button=document.createElement("button");
      button.type="button";
      button.dataset.page=id;
      nav.append(button);
    }
    button.textContent=label;
    if(id==="custom")button.dataset.custom119="matches";
    else button.onclick=()=>{
      if(window.inMatch && id!=="online")return page("online");
      if(commands[id])commands[id]();
      else openDestination97(id);
    };
  }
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
  let v = "light";
  try {
    v = localStorage.getItem("gm-ui-mode") || v;
  } catch {}
  set(v);
  theme.onclick = () =>
    set(document.body.dataset.ui === "light" ? "dark" : "light");
  let deferredInstall;
  const install = document.createElement("button");
  const homeInstall = document.createElement("button");
  const installed = () =>
    matchMedia("(display-mode: standalone)").matches ||
    navigator.standalone === true;
  function refreshInstall() {
    for (const b of [install, homeInstall]) {
      b.textContent = "Install App";
      b.hidden = installed();
      if (b === homeInstall) b.style.display = installed() ? "none" : "block";
    }
  }
  window.addEventListener("beforeinstallprompt", (event) => {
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
      try {
        await prompt.prompt();
        await prompt.userChoice;
        return;
      } catch {}
    }
    const ios =
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const dialog = document.createElement("dialog");
    Object.assign(dialog.style, {
      width: "min(90vw,420px)",
      maxWidth: "90vw",
      padding: "24px",
      border: "1px solid var(--ui-line)",
      borderRadius: "16px",
      background: "var(--ui-panel)",
      color: "var(--ui-text)",
      boxSizing: "border-box",
    });
    const heading = document.createElement("h2");
    heading.textContent = "Install GM Academy";
    heading.id = "installTitle";
    dialog.setAttribute("aria-labelledby", heading.id);
    const intro = document.createElement("p");
    intro.textContent = "Free access from your home screen.";
    const steps = document.createElement("ol");
    for (const step of ios
      ? [
          "Open this website in Safari.",
          "Tap the Share button (square with an upward arrow).",
          "Choose Add to Home Screen. If needed, scroll down or tap More.",
          "Tap Add to finish.",
        ]
      : [
          "Open your browser menu.",
          "Choose Install app or Add to Home screen, if available.",
          "Confirm installation.",
        ]) {
      const li = document.createElement("li");
      li.textContent = step;
      li.style.marginBottom = "12px";
      steps.append(li);
    }
    const close = document.createElement("button");
    close.textContent = "Got it";
    close.style.cssText =
      "width:100%;min-height:44px;background:var(--ui-action);color:var(--ui-ink);font-weight:700;border-radius:10px";
    close.onclick = () => dialog.close();
    dialog.append(heading, intro, steps, close);
    document.body.append(dialog);
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    if (typeof dialog.showModal === "function") dialog.showModal();
    else {
      dialog.remove();
      alert([...steps.children].map((step) => step.textContent).join("\n"));
    }
  }
  install.onclick = homeInstall.onclick = installApp;
  homeInstall.className = "royal-install";
  const installBar = document.createElement("div");
  installBar.setAttribute("role","banner");
  installBar.className = "academy-install-bar";
  const brand = document.createElement("strong");
  brand.textContent = " GM Academy";
  const emblem = new Image();
  emblem.src = "assets/192.png";
  emblem.className = "gmMark";
  emblem.alt = "";
  brand.prepend(emblem);
  const menu = document.createElement("button");
  menu.type = "button";
  menu.id = "drawer71";
  menu.setAttribute("aria-label","Open academy menu");
  menu.setAttribute("aria-haspopup","dialog");

  menu.setAttribute("aria-expanded","false");
  menu.innerHTML='<svg width="25" height="25" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18M3 12h18M3 19h18" stroke="currentColor" stroke-linecap="round" stroke-width="2"/></svg>';
  menu.onclick = () => openTools();
  menu.setAttribute("aria-label","Open academy menu");
  homeInstall.setAttribute("aria-label","Install App");
  installBar.append(menu,brand, homeInstall, (globalThis.academyViews ?? document).getElementById("activityBell"));
  document.body.prepend(installBar);
  Object.assign(installBar.style, {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "8px",
    padding: "8px 12px",
    borderBottom: "1px solid var(--ui-line)",
  });
  Object.assign(homeInstall.style, {
    display: "block",
    margin: "0",
    minHeight: "44px",
    padding: "10px 14px",
    background: "var(--ui-action)",
    color: "var(--ui-ink)",
    fontWeight: "700",
    borderRadius: "10px",
  });
  homeInstall.style.setProperty("display", installed() ? "none" : "block");
  refreshInstall();
  tools.append(theme, install);
  (globalThis.academyViews ?? document).getElementById("settings").append(tools);
  const drawer = document.createElement("dialog");
  drawer.id = "tools62";
  drawer.setAttribute("aria-label", "Academy tools");
  const top = document.createElement("div");
  top.className = "toolsHead62";
  const title = document.createElement("strong");
  title.textContent = "GM Academy";
  const dismiss = document.createElement("button");
  dismiss.textContent = "×";
  dismiss.setAttribute("aria-label", "Close menu");
  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = "Find a tool";
  search.setAttribute("aria-label", "Find a tool");
  top.append(title, dismiss, search);
  drawer.append(top);

  const sections = [];
  const parked=window.academyViews.parked;
  parked.append(nav);
  const buttons = [...nav.querySelectorAll("button[data-page]")];
  const marks = {
    importGame:"M12 2v13m-5-5 5 5 5-5M4 14v6h16v-6",
    analysisBoard:"M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18",
    explorer:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M16 8l-6 2-2 6 6-2z",
    editor:"M3 21l5-1L21 7l-4-4L4 16zM14 6l4 4",
    scanner:"M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M7 7h10v10H7zM3 12h18",
    chessClock:"M21 14a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 2h6M12 5V2m0 7v5l3 2",
    endings:"M5 3h14v4l-3 3v6l3 3v2H5v-2l3-3v-6L5 7zM8 10h8M8 16h8",
    circle:"M9 12a4 4 0 1 1 0-8 4 4 0 1 1 0 8M2 21v-2q0-4 7-4t7 4v2M16 4q6 4 0 8m2 4q4 0 4 5",
    study:"M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15",
    gameReview:"M3 4v16h18M6 15l4-5 4 2 6-8",
    support:"M5 18H3V4h18v14H10l-5 4zM8 9h8M8 13h4",
    settings:"M2 6h7m4 0h9M9 3v6M2 17h12m4 0h4M15 14v6"
  };
  const groupIcons=["endings","study","explorer","gameReview"];
  const ns="http://www.w3.org/2000/svg";
  for(const button of buttons){
    const id=button.dataset.page;
    if(id==="home")continue;
    const icon=document.createElementNS(ns,"svg");
    icon.setAttribute("viewBox","0 0 24 24");
    icon.setAttribute("aria-hidden","true");
    const path=document.createElementNS(ns,"path");
    path.setAttribute("d",marks[id]||marks[groupIcons[groups.findIndex(([,ids])=>ids.includes(id))]]||marks.settings);
    icon.append(path);
    button.prepend(icon);
  }
  const empty = document.createElement("p");
  empty.textContent = "No matching tools";
  const utilityRow=document.createElement("div");
  utilityRow.className="toolRows66 utilityRow227";
  const filter = () => {
    const q = search.value.trim().toLowerCase();
    nav.classList.toggle("searching349",!!q);
    let count = 0;
    for (const section of sections) {
      let hits = 0;
      for (const button of section.querySelectorAll("button")) {
        button.hidden = !(section.dataset.group + " " + button.textContent)
          .toLowerCase()
          .includes(q);
        if (!button.hidden) hits++;
      }
      section.hidden = !hits || (!q && !!dropdown && section.dataset.group!==dropdown);
      section.open = !!q && !!hits;
      count += hits;
    }
    for(const button of utilityRow.children){
      button.hidden=(!q && !!dropdown) || !button.textContent.toLowerCase().includes(q);
      if(!button.hidden)count++;
    }
    empty.hidden = !!count;
  };
  let dropdown="", trigger;
  function close() {
    if (!drawer.open) return;
    drawer.close();
    trigger?.setAttribute("aria-expanded","false");
    trigger?.focus({preventScroll:true});
    dropdown="";
    drawer.classList.remove("dropdown227");
    drawer.style.removeProperty("--menu-left");
    drawer.remove();
    menu.setAttribute("aria-expanded","false");
    nav.replaceChildren(...buttons);
    for (const b of buttons){
      b.hidden=false;
      if(b.dataset.hint349){
        delete b.dataset.hint349;
        b.removeAttribute("aria-description");
      }
    }
    nav.classList.remove("royal-open");
    parked.append(nav);
    document.body.classList.remove("toolsOpen62");
    sections.length = 0;
  }
  function openTools(category = "", opener=menu) {
    if (drawer.open) return;
    trigger=opener;
    trigger.setAttribute("aria-expanded","true");
    dropdown=layout.matches?category:"";
    if(dropdown){
      drawer.classList.add("dropdown227");
      const left=trigger.getBoundingClientRect().left;
      drawer.style.setProperty("--menu-left",Math.max(8,Math.min(left,innerWidth-376))+"px");
    }
    search.value = "";
    document.body.append(drawer);
    drawer.append(nav);
    nav.classList.add("royal-open");
    nav.replaceChildren();
    for (const [label, ids] of groups) {
      const section = document.createElement("details");
      section.dataset.group = label;
      const heading = document.createElement("summary");
      heading.textContent = label;
      section.ontoggle = () => {
        if (section.open && !search.value.trim()) {
          for (const other of sections) if (other !== section) other.open = false;
          if (heading.getBoundingClientRect().top < search.getBoundingClientRect().bottom)
            drawer.scrollTop += heading.getBoundingClientRect().top - search.getBoundingClientRect().bottom - 14;
        }
      };
      section.append(heading);
      const list=document.createElement("div");
      list.className="toolRows66";
      const [first,hint]=shortcut349(label,ids);
      for (const id of [first,...ids.filter(id=>id!==first)]) {
        const button=buttons.find(b=>b.dataset.page===id);
        if(!button)continue;
        if(id===first){
          button.dataset.hint349=hint;
          button.setAttribute("aria-description",hint);
        }
        list.append(button);
      }
      section.append(list);
      sections.push(section);
      nav.append(section);
    }
    utilityRow.replaceChildren(...buttons.filter(b=>utilityIds.includes(b.dataset.page)));
    nav.append(utilityRow,empty);
    filter();
    document.body.classList.add("toolsOpen62");
    dismiss.autofocus=true;
    drawer.showModal();
    const selected=sections.find(section=>section.dataset.group===category);
    if(selected){
      selected.open=true;
      nav.prepend(selected);
      selected.querySelector("summary").focus();
    }else search.focus();
    drawer.scrollTop = 0;
  }
  search.oninput = () => {filter();drawer.scrollTop=0};

  dismiss.onclick = close;
  drawer.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  drawer.onclick = e => {
    if(e.target!==drawer)return;
    const r=drawer.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();
  };
  for (const b of buttons) b.addEventListener("click", close);
  matchMedia("(min-width:721px)").addEventListener("change", close);
  // Desktop and mobile use the same destinations and the same searchable drawer.
  const element = (tag, cls, text = "") => {
    const node = document.createElement(tag);
    node.className = cls;
    node.textContent = text;
    return node;
  };
  const iconPaths = {
    study: "M4 3h15v18H4zM8 3v18M11 8h5m-5 4h4",
    coach: "M3 3h18v13H11l-6 5v-5H3zM8 12l3-4 2 2 3-3",
    home: "M2 11 12 2l10 9M5 9v12h5v-7h4v7h5V9",
    menu: "M4 6h16M4 12h16M4 18h16",
    play: "M5 21h14l-1-3H6l4-4 2-5-5 4-3-3 5-6V2l4 2q6 2 5 14M10 7h.1",
    puzzle: "M12 2 21 12 12 22 3 12zM12 8l3 4-3 4-3-4z",
    learn: "M12 6q-5-3-10-2v14q5-1 10 2 5-3 10-2V4q-5-1-10 2v14",
    train: "M3 8v8M6 5v14m12-14v14m3-11v8M6 12h12",
    watch: "M3 5h18v13H3zM10 9l5 3-5 3zm-2 12h8",
    community: "M9 12a4 4 0 1 1 0-8 4 4 0 1 1 0 8M2 21v-2q0-4 7-4t7 4v2M16 4q6 4 0 8m2 4q4 0 4 5",
    analysis: "M3 4v16h18M6 15l4-5 4 2 6-8",
    more: "M4 12h.1m7.9 0h.1m7.9 0h.1",
    search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6",
    help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3v.1",
    settings: "M3 7h5m5 0h8M3 17h9m5 0h4M13 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0m4 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0",
  };
  function navigationIcon(name) {
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", iconPaths[name]);
    svg.append(path);
    return svg;
  }
  function railButton(label, icon, action) {
    const b = element("button", "railItem77");
    b.type = "button";
    if (icon) {
      b.append(navigationIcon(icon));
      b.dataset.icon = icon;
    }
    b.append(element("span", "", label));
    if (icon) { b.title=label; b.setAttribute("aria-label",label); }
    b.onclick = action;
    return b;
  }
  const brandButton = element("button", "homeLink77");
  brandButton.type = "button";
  brandButton.setAttribute("aria-label","GM Academy home");
  brandButton.onclick = () => page("home");
  brand.replaceWith(brandButton);
  brandButton.append(brand);
  const rail = element("nav", "rail77");
  rail.setAttribute("role", "navigation");
  rail.setAttribute("aria-label", "Main");
  const routes = [
    ["Play","play","online"], ["Learn","learn","study"], ["Train","train","lab"],
    ["Compete & Analyze","analysis","analysisBoard"]
  ];
  const categoryFor=id=>{
    if(["circle","progress","account"].includes(id))return id;
    const index=groups.findIndex(([,ids])=>ids.includes(id));
    return routes[index]?.[2];
  };
  function popupButton(button){
    button.setAttribute("aria-haspopup","dialog");
    button.setAttribute("aria-expanded","false");
    return button;
  }
  for(const [label,icon,id] of routes){
    const btn=popupButton(railButton(label,icon,()=>openTools(label,btn)));
    btn.dataset.route=id;
    btn.dataset.destination=id;
    const iconBox=element("span","royal-bottom-icon");
    iconBox.append(btn.querySelector("svg"));
    btn.prepend(iconBox);
    rail.append(btn);
  }
  const friends=document.createElement("button");
  friends.type="button";
  friends.id="friendsTab266";
  friends.title="Friends";
  friends.setAttribute("aria-label","Friends");
  friends.dataset.route="circle";
  friends.append(navigationIcon("community"));
  friends.onclick=()=>{
    if(!window.inMatch)openDestination97("circle");
  };
  const actions=element("div","railActions77");
  const find=popupButton(railButton("Search","search",()=>openTools("",find)));
  const progress=railButton("Progress","",()=>openDestination97("progress"));
  progress.id="progress227";
  const account=railButton("Account","",()=>openDestination97("account"));
  account.setAttribute("aria-label","My account");
  account.id="myAccount78";
  account.classList.add("join77");
  progress.dataset.route="progress";
  account.dataset.route="account";
  actions.append(progress,find,account);
  const utilities=element("div","utilities78");
  brandButton.after(rail,utilities,actions);
  const bell=byId("activityBell");
  const layout=matchMedia("(min-width:721px)");
  // Keep the same Friends button and unread count beside the bell at both sizes.
  const placeBell=()=>{
    rail.className=layout.matches?"rail77":"royal-bottom";
    if(layout.matches){
      brandButton.after(rail);
      utilities.append(friends,bell);
      actions.prepend(progress);
      actions.append(account);
    }else{
      document.body.append(rail);
      installBar.append(progress,account,friends,bell);
    }
  };
  layout.addEventListener("change",placeBell);
  placeBell();
  function markRoute(id) {
    const group=groups.find(([,ids])=>ids.includes(id));
    if(group&&remember349.has(id)&&window.academyLocalProfile&&window.academyLocalProfile!=="guest"){
      try{sessionStorage.setItem(recentKey349(group[0]),id)}catch{}
    }
    if(id==="home")brandButton.setAttribute("aria-current","page");
    else brandButton.removeAttribute("aria-current");
    // Reused menu entries live in a fragment between visits.
    for(const button of buttons){
      if(button.dataset.page===id)button.setAttribute("aria-current","page");
      else button.removeAttribute("aria-current");
    }
    const route = categoryFor(id);
    for (const b of [...rail.querySelectorAll("[data-route]"),friends,progress,account]) {
      b.classList.toggle("active",b.dataset.route===route);
      if (b.dataset.route === route) b.setAttribute("aria-current","page");
      else b.removeAttribute("aria-current");
    }
  }
  window.addEventListener("visit", e => markRoute(e.detail));
  markRoute(window.academyViews.current);
})();
