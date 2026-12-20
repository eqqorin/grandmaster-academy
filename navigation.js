(() => {
  const nav = document.getElementById("nav"),
    choice = document.getElementById("navChoice");
  const groups = [
    ["Play", ["online","arena","adventure","ghost","rescueGame"]],
    ["Puzzles", ["tactics","dailyThree","rush","sprint","lab"]],
    ["Learn", ["study","paths","course","coach","road","creator"]],
    ["Watch & review", ["watch","gameReview","analysisBoard","retryGames","chessDNA","review"]],
    ["Community", ["players","circle","groups66","rivalry","realm"]],
    ["Tools", ["importGame","editor","scanner","chessClock","endings"]],
    ["Events", ["showmatch","championship","teamBoss","hall"]],
    ["Openings", ["library","catalog","explorer","book","train"]],
    ["Account & help", ["account","progress","activity66","settings","support"]],
  ];
  const rush = document.createElement("button");
  rush.dataset.page = "rush";
  rush.textContent = "Puzzle Rush";
  rush.onclick = () => page("rush");
  nav.append(rush);
  for (const [label, ids] of groups) {
    const group = document.createElement("optgroup");
    group.label = label;
    for (const id of ids) {
      const item = nav.querySelector('[data-page="' + id + '"]');
      group.append(new Option(item.textContent, id));
    }
    choice.append(group);
  }
  const menuLabel = new Option("All tools", "", true, true);
  menuLabel.disabled = true;
  choice.prepend(menuLabel);
  choice.setAttribute("aria-label", "All academy tools");
  choice.onchange = () =>
    nav.querySelector('[data-page="' + choice.value + '"]').click();
  new MutationObserver(() => {
    let b = nav.querySelector(".active");
    if (b)
      choice.value = [
        "home",
        "online",
        "watch",
        "players",
        "paths",
        "hall",
        "account",
      ].includes(b.dataset.page)
        ? ""
        : b.dataset.page;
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
      border: "1px solid #b99257",
      borderRadius: "16px",
      background: "#201329",
      color: "#fff5e6",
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
      "width:100%;min-height:44px;background:#e9c37e;color:#201329;font-weight:700;border-radius:10px";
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
  emblem.src = "assets/512.png";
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
    borderBottom: "1px solid #8b6c39",
  });
  Object.assign(homeInstall.style, {
    display: "block",
    margin: "0",
    minHeight: "44px",
    padding: "10px 14px",
    background: "#e9c37e",
    color: "#201329",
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
    retryGames:"M3 10a9 9 0 1 1 1 7M3 4v6h6M12 8v5l3 2",
    gameReview:"M3 4v16h18M6 15l4-5 4 2 6-8",
    support:"M5 18H3V4h18v14H10l-5 4zM8 9h8M8 13h4",
    settings:"M2 6h7m4 0h9M9 3v6M2 17h12m4 0h4M15 14v6"
  };
  const groupIcons=["endings","study","study","gameReview","circle","explorer","endings","study","settings"];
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
  function openTools() {
    if (drawer.open) return;
    search.value = "";
    drawer.append(nav);
    nav.classList.add("royal-open");
    for (const [label, ids] of groups) {
      const section = document.createElement("div");
      section.dataset.group = label;
      const heading = document.createElement("h3");
      heading.textContent = label;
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
  const bottom = document.createElement("nav");
  bottom.className = "royal-bottom";
  bottom.setAttribute("aria-label", "Quick navigation");
  const destinations = [
    ["home", "Home", "⌂"],
    ["online", "Play", "♞"],
    ["tactics", "Puzzles", "✦"],
    ["paths", "Learn", "▤"],
    ["more", "More", "☰"],
  ];
  for (const [page, label, glyph] of destinations) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.destination = page;
    if (page === "more") b.setAttribute("aria-haspopup", "dialog");
    const mark = document.createElement("span");
    mark.className = "royal-bottom-icon";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = glyph;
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
  const sync = () => {
    for (const b of bottom.querySelectorAll("button")) {
      const active =
        nav.querySelector(".active")?.dataset.page === b.dataset.destination;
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
  function refreshScore() {
    const data = window.academyScore?.();
    if (!data || !Number.isFinite(data.xp)) return;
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
  document.addEventListener("visibilitychange", refreshScore);
  document.addEventListener("click", () => queueMicrotask(refreshScore));
  refreshScore();
})();
