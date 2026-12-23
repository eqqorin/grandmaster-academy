(() => {
  const nav = document.getElementById("nav");
  const groups = [
    ["Play", ["online","arena"]],
    ["Puzzles", ["lab","double97","rush","dailyThree","guessElo","captures","tactics"]],
    ["Learn", ["coach","paths","study","creator"]],
    ["Games & review", ["journal84","watch","gameReview","analysisBoard","review"]],
    ["Community", ["players","circle"]],
    ["Tools", ["importGame","editor","scanner","chessClock","endings"]],
    ["Openings", ["library","train"]],
    ["Account & help", ["account","progress","activity66","settings","support"]],
  ];
  const rush = document.createElement("button");
  rush.dataset.page = "rush";
  rush.textContent = "Tactics Trial";
  rush.onclick = () => page("rush");
  nav.append(rush);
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
    heading.textContent = "Install Grandmaster Academy";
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
  installBar.className = "academy-install-bar";
  const brand = document.createElement("strong");
  brand.textContent = " Grandmaster Academy";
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
  menu.setAttribute("aria-controls","tools62");
  menu.setAttribute("aria-expanded","false");
  menu.innerHTML='<svg width="25" height="25" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18M3 12h18M3 19h18" stroke="currentColor" stroke-linecap="round" stroke-width="2"/></svg>';
  menu.onclick = openTools;
  homeInstall.setAttribute("aria-label","Install App");
  installBar.append(menu,brand, homeInstall, document.getElementById("activityBell"));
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
  document.getElementById("settings").append(tools);
  const drawer = document.createElement("dialog");
  drawer.id = "tools62";
  drawer.setAttribute("aria-label", "Academy tools");
  const top = document.createElement("div");
  top.className = "toolsHead62";
  const title = document.createElement("strong");
  title.textContent = "Grandmaster Academy";
  const dismiss = document.createElement("button");
  dismiss.textContent = "×";
  dismiss.setAttribute("aria-label", "Close menu");
  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = "Find a tool";
  search.setAttribute("aria-label", "Find a tool");
  top.append(title, dismiss, search);
  drawer.append(top);
  document.body.append(drawer);
  const sections = [];
  const anchor = document.createComment("desktop navigation");
  nav.before(anchor);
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
  const groupIcons=["endings","study","study","gameReview","circle","explorer","study","settings"];
  const ns="http://www.w3.org/2000/svg";
  for(const button of buttons){
    const id=button.dataset.page;
    if(id==="home")continue;
    const icon=document.createElementNS(ns,"svg");
    icon.setAttribute("viewBox","0 0 24 24");
    icon.setAttribute("aria-hidden","true");
    const path=document.createElementNS(ns,"path");
    path.setAttribute("d",marks[id]||marks[groupIcons[groups.findIndex(([,ids])=>ids.includes(id))]]);
    icon.append(path);
    button.prepend(icon);
  }
  const empty = document.createElement("p");
  empty.textContent = "No matching tools";
  const filter = () => {
    const q = search.value.trim().toLowerCase();
    let count = 0;
    for (const section of sections) {
      let hits = 0;
      for (const button of section.querySelectorAll("button")) {
        button.hidden = !(section.dataset.group + " " + button.textContent)
          .toLowerCase()
          .includes(q);
        if (!button.hidden) hits++;
      }
      section.hidden = !hits;
      section.open = !!q && !!hits;
      count += hits;
    }
    empty.hidden = !!count;
  };
  function close() {
    if (!drawer.open) return;
    drawer.close();
    menu.setAttribute("aria-expanded","false");
    nav.replaceChildren(...buttons);
    for (const b of buttons) b.hidden = false;
    nav.classList.remove("royal-open");
    anchor.after(nav);
    document.body.classList.remove("toolsOpen62");
    sections.length = 0;
  }
  function openTools(focusSearch = false) {
    if (drawer.open) return;
    search.value = "";
    drawer.append(nav);
    nav.classList.add("royal-open");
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
      for (const id of ids) list.append(buttons.find((b)=>b.dataset.page===id));
      section.append(list);
      sections.push(section);
      nav.append(section);
    }
    nav.append(empty);
    filter();
    document.body.classList.add("toolsOpen62");
    dismiss.autofocus=true;
    drawer.showModal();
    if (focusSearch === true) search.focus();
    menu.setAttribute("aria-expanded","true");
    drawer.scrollTop = 0;
  }
  search.oninput = () => {filter();drawer.scrollTop=0};

  dismiss.onclick = close;
  drawer.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  drawer.onclick = (e) => {
    if (
      e.target === drawer &&
      e.clientX >= drawer.getBoundingClientRect().right
    )
      close();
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
  brandButton.setAttribute("aria-label","Grandmaster Academy home");
  brandButton.onclick = () => page("home");
  brand.replaceWith(brandButton);
  brandButton.append(brand);
  const rail = element("div", "rail77");
  rail.setAttribute("role", "navigation");
  rail.setAttribute("aria-label", "Main");
  const routes = [
    ["Today", "home", "home"],
    ["Play", "play", "online"],
    ["Train", "train", "lab"],
    ["Study", "study", "study"],
    ["Progress", "analysis", "progress"],
    ["Analysis", "analysis", "analysisBoard"],
  ];
  for (const [label, icon, id] of routes) {
    const btn = railButton(label, icon, () => {
      if(id==="home"||id==="analysisBoard"||id==="progress") page(id);
      else openDestination97(id);
    });
    btn.dataset.route = id;
    rail.append(btn);
  }
  const more = railButton("More", "more", () => openTools());
  const find = railButton("Search", "search", () => openTools(true));
  for (const b of [more, find]) {
    b.setAttribute("aria-haspopup", "dialog");
    b.setAttribute("aria-controls", "tools62");
  }
  rail.append(more);
  const actions = element("div", "railActions77");
  const account = railButton("My account", "", () => page("account"));
  account.id="myAccount78";
  account.classList.add("member77", "join77");
  actions.append(find,account);
  const utilities = element("div", "utilities78");
  for (const [label, icon, dest] of [["Friends","community","circle"],["Help & support","help","support"],["Settings","settings","settings"]]) {
    const item = railButton(label, icon, () => page(dest));
    item.title = label;
    item.setAttribute("aria-label", label);
    utilities.append(item);
  }
  brandButton.after(rail, utilities, actions);
  const bell = document.getElementById("activityBell");
  const layout = matchMedia("(min-width:721px)");
  const placeBell = () => {
    if (layout.matches) utilities.lastChild.before(bell);
    else installBar.append(bell);
  };
  layout.addEventListener("change", placeBell);
  placeBell();
  function markRoute(id) {
    const route = ({
      variants:"online",vision:"study",captures:"lab",guessElo:"lab",double97:"lab",
      arena:"online",watch:"online",tactics:"lab",dailyThree:"lab",rush:"lab",coach:"lab",activity66:"progress",journal84:"progress",
      library:"study",creator:"study",paths:"study",course:"study",train:"study",endings:"study",
      gameReview:"analysisBoard",review:"analysisBoard",importGame:"analysisBoard",editor:"analysisBoard",
    })[id] || id;
    for (const b of rail.querySelectorAll("[data-route]")) {
      if (b.dataset.route === route) b.setAttribute("aria-current","page");
      else b.removeAttribute("aria-current");
    }
  }
  window.addEventListener("visit", e => markRoute(e.detail));
  const bottom = document.createElement("nav");
  bottom.className = "royal-bottom";
  bottom.setAttribute("aria-label", "Quick navigation");
  const destinations = [
    ["home", "Today", "home"],
    ["online", "Play", "play"],
    ["lab", "Train", "train"],
    ["study", "Study", "study"],
    ["more", "More", "menu"],
  ];
  for (const [page, label, glyph] of destinations) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.destination = page;
    if (page === "more") b.setAttribute("aria-haspopup", "dialog");
    const mark = document.createElement("span");
    mark.className = "royal-bottom-icon";
    mark.setAttribute("aria-hidden", "true");
    mark.append(navigationIcon(glyph));
    b.append(mark, document.createTextNode(label));
    b.onclick = () => {
      if (page === "more") {
        openTools();
        return;
      }
      nav.querySelector('[data-page="' + page + '"]').click();
    };
    bottom.append(b);
  }
  document.body.append(bottom);
  const bottomButtons=bottom.querySelectorAll("button");
  const sync = () => {
    const page = nav.querySelector(".active")?.dataset.page;
    for (const b of bottomButtons) {
      const category = ({guessElo:"lab",double97:"lab",tactics:"lab",dailyThree:"lab",rush:"lab",captures:"lab",coach:"lab",arena:"online",watch:"online",variants:"online",paths:"study",creator:"study",library:"study",course:"study",train:"study",endings:"study"})[page] || page;
      const active = category === b.dataset.destination || (b.dataset.destination==="more" && !["home","online","lab","study"].includes(category));
      b.classList.toggle("active", active);
      if (active) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    }
  };
  new MutationObserver(sync).observe(nav, {
    subtree: true,
    attributes: true,
    attributeFilter: ["class"],
  });
  sync();
  markRoute(nav.querySelector(".active")?.dataset.page || "home");
  let lastScore='',scoreFrame;
  function refreshScore() {
    const data = window.academyScore?.();
    if (!data || !Number.isFinite(data.xp)) return;
    const signature=JSON.stringify([data.xp,data.rank,data.level]);
    if(signature===lastScore)return;
    lastScore=signature;
    document.getElementById("royalXP").textContent =
      data.xp.toLocaleString() + " XP";
    document.getElementById("royalRank").textContent = data.rank;
    document.getElementById("royalXPBar").value = data.xp % 100;
    document.getElementById("royalLevel").textContent =
      "Level " +
      (Math.floor(data.xp / 100) + 1) +
      " · " +
      (100 - (data.xp % 100)) +
      " XP to next level";
  }
  window.addEventListener("load", refreshScore);
  window.addEventListener("refreshScore115", refreshScore);
  document.addEventListener("visibilitychange", refreshScore);
  document.addEventListener("click", event=>{
    if(scoreFrame||event.target.closest?.('.board,#liveBoard,#aboard'))return;
    scoreFrame=requestAnimationFrame(()=>{scoreFrame=0;refreshScore()});
  });
  window.addEventListener('visit',refreshScore);
  refreshScore();
})();
