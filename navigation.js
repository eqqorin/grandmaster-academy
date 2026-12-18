(() => {
  const nav = document.getElementById("nav"),
    choice = document.getElementById("navChoice");
  for (const b of nav.querySelectorAll("button")) {
    let o = document.createElement("option");
    o.value = b.dataset.page;
    o.textContent = b.textContent;
    choice.append(o);
  }
  choice.onchange = () =>
    nav.querySelector('[data-page="' + choice.value + '"]').click();
  new MutationObserver(() => {
    let b = nav.querySelector(".active");
    if (b) choice.value = b.dataset.page;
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
  let install = document.createElement("button");
  install.textContent = "Add to home screen";
  install.onclick = () =>
    alert(
      "On iPhone: open this site in Safari, tap Share, then Add to Home Screen. On Android or desktop, use your browser install or shortcut menu if available. Load once online to cache training tools for offline use.",
    );
  tools.append(theme, install);
  nav.after(tools);
})();
