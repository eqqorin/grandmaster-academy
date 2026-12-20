(() => {
  const nav = document.getElementById("nav"),
    choice = document.getElementById("navChoice");
  const groups = [
    ["Play", ["online", "arena", "watch"]],
    ["Puzzles", ["tactics", "rush", "lab", "sprint"]],
    ["Study", ["paths", "study", "course", "coach", "gameReview", "train", "review"]],
    ["Openings", ["library", "catalog", "book"]],
    ["Community", ["players", "hall", "realm"]],
    ["Personal", ["progress", "account", "settings", "support"]],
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
  installBar.append(brand, homeInstall);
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
  title.textContent = "Academy tools";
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
      for (const id of ids)
        section.append(buttons.find((b) => b.dataset.page === id));
      sections.push(section);
      nav.append(section);
    }
    nav.append(empty);
    filter();
    document.body.classList.add("toolsOpen62");
    drawer.showModal();
    drawer.scrollTop = 0;
  }
  search.oninput = filter;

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
