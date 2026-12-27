// Shared by the public previews, the Academy and the standalone puzzle page.
// profile-storage.js scopes this preference to the current guest or player.
(() => {
  const key = "gm-appearance";
  const studio={
    grandmaster:["Grandmaster Emerald & Cream","#f3f1e6","#4e7a5b","rgba(234,179,8,.38)"],
    brass:["Sovereign Walnut & Brass","#edd6b4","#9e6b43","#ffb52980"],
    oxford:["Oxford Slate & Chalk","#e5e9ec","#435666","#66ceff82"],
    champagne:["Royal Obsidian & Gold","#8f96a3","#232730","#ffdb8587"],
    sage:["Scholar's Linen & Sage","#f4f2eb","#879e82","#edc45d75"],
    crimson:["Crimson Tournament","#f2e6df","#8c3b3b","#ffc85b80"]
  };
  const curated={
    ...studio,
    brown:["Brown","#f0d9b5","#b58863","#ffbf368c"],
    blue:["Blue","#dee3e6","#8ca2ad","#68d9ff8c"],
    green:["Green","#ffffdd","#86a666","rgba(255,255,51,.45)"],
    maple:["Wood / Maple","#e8cfa9","#b88762","#ffbb378c"],
    graphite:["Dark Slate","#9e9e9e","#4a4a4a","#ffdd638c"],
    emerald:["Academy Emerald","#eeeed2","#769656","rgba(255,255,51,.45)"],
    heritage:["Walnut Heritage","#f0d9b5","#b58863","#ffb62f85"],
    midnight:["Midnight Slate","#dee3e6","#4b6478","#55ddff88"],
    luxury:["Royal Obsidian","#9ea6b2","#2b313a","#e7bb5d91"],
    broadcast:["Classic Tournament Blue","#eae9d2","#4b7399","#ffe5588c"]
  };
  const themes = {
    ...Object.fromEntries(Object.entries(curated).map(([k,v])=>[k,v.slice(1)])),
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
  // Follow Quick Play until the player explicitly chooses a palette.
  // Keep existing named and custom board choices unchanged.
  const quickBoard = ["#f5ecd8","#587b67",themes.grandmaster[2]];
  const defaults = {theme:"grandmaster", piece:"sovereign", light:quickBoard[0], dark:quickBoard[1]};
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
      ? [cfg.light,cfg.dark]
      : cfg.theme === "grandmaster" && cfg.boardChoice !== "player"
        ? quickBoard : themes[cfg.theme] || themes.match;
    const style = document.documentElement.style;
    style.setProperty("--light",pair[0]);
    style.setProperty("--dark",pair[1]);
    style.setProperty("--recent233",pair[2]||"#ffe52f91");
    style.setProperty("--rank233","color-mix(in srgb,"+pair[1]+" 52%,black)");
    style.setProperty("--file233","color-mix(in srgb,"+pair[0]+" 55%,white)");
    return pair;
  }
  window.academyBoardTheme = {key, defaults, read, apply,curated,studio};
  apply(read());
})();
