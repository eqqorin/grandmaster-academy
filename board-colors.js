// Shared by the public previews, the Academy and the standalone puzzle page.
// profile-storage.js scopes this preference to the current guest or player.
(() => {
  const key = "gm-appearance";
  const themes = {
    match: ["#e9e6d8", "#607e9d"],
    contrast: ["#fff7d6", "#345d89"],
    forest: ["#eeeed2", "#769656"],
    amethyst: ["#ede5d9", "#927fa4"],
    obsidian: ["#d5c8df", "#393044"],
    imperial: ["#f3db9e", "#80603a"],
    aurora: ["#dcf6ed", "#37706b"],
    classic: ["#e7d5b1", "#91734f"],
    ocean: ["#dce8ef", "#547a99"],
    slate: ["#d9dce1", "#737c8b"],
    royal: ["#e9ddf4", "#48215f"],
  };
  const defaults = {theme:"match", light:themes.match[0], dark:themes.match[1]};
  const valid = value => typeof value === "string" && /^#[\da-f]{6}$/i.test(value);
  function read() {
    let cfg = {...defaults};
    try { Object.assign(cfg, JSON.parse(localStorage.getItem(key))); } catch {}
    // v90 saved amethyst even when the player never touched the menu.
    // Resolve that implicit default without rewriting synced records on load.
    const custom = cfg.theme === "custom" && valid(cfg.light) && valid(cfg.dark);
    if ((!Object.hasOwn(themes,cfg.theme) && !custom) ||
        (cfg.theme === "amethyst" && cfg.boardChoice !== "player")) {
      Object.assign(cfg, defaults);
    }
    return cfg;
  }
  function apply(cfg) {
    const pair = cfg.theme === "custom" && valid(cfg.light) && valid(cfg.dark)
      ? [cfg.light,cfg.dark] : themes[cfg.theme] || themes.match;
    const style = document.documentElement.style;
    style.setProperty("--light",pair[0]);
    style.setProperty("--dark",pair[1]);
    return pair;
  }
  window.academyBoardTheme = {key, defaults, read, apply};
  apply(read());
})();
