// Server results are only inserted through textContent.
export function initRealms(request, signedIn, honor) {
  const el = (id) => document.getElementById(id),
    content = el("realmContent"),
    message = el("realmMessage");
  let target = null, seq = 0, report;
  function add(root, tag, text = "", cls = "") {
    const n = document.createElement(tag);
    n.textContent = text;
    n.className = cls;
    root.append(n);
    return n;
  }
  function action(root, label, fn) {
    const n = add(root, "button", label);
    n.type = "button";
    n.onclick = fn;
    return n;
  }
  function panel(root = content, cls = "") {
    return add(root, "article", "", "panel " + cls);
  }
  function promptPlayer(root) {
    add(
      root,
      "p",
      signedIn()
        ? "Choose a public name in Play online to join."
        : "Sign in and choose a public player name to join.",
    );
    action(root, signedIn() ? "Choose name" : "Sign in", () =>
      page(signedIn() ? "online" : "account"),
    );
  }
  function career() {
    const bar = add(content, "form", "", "controls");
    const input = add(bar, "input");
    input.placeholder = "Player name";
    input.maxLength = 20;
    input.required = true;
    input.pattern = "[A-Za-z][A-Za-z0-9_]{2,19}";
    input.setAttribute("aria-label", "Public player name");
    input.value = target || "";
    add(bar, "button", "Find player").type = "submit";
    bar.onsubmit = (e) => {
      e.preventDefault();
      select(input.value.trim());
    };
    if (target) action(bar, "My profile", () => select());
    const p = report.career,
      card = panel(content, "careerCard");
    if (!p) {
      if (target)
        add(card, "p", "No profile found. Check the public player name.");
      else promptPlayer(card);
      return;
    }
    add(card, "small", p.mine ? "YOUR RATED CAREER" : "RATED CAREER");
    const heading=add(card, "h2", p.handle);
    window.academyFlags?.([p.handle]).then(flags=>{
      heading.replaceChildren(window.academyFlag(flags[p.handle]),p.handle);
    });
    action(card, "Game history", () => window.openAcademyPlayer(p.handle));
    const best = Math.min(...p.medals.map((x) => x.place));
    add(
      card,
      "strong",
      best <= 10
        ? honor(best)
        : p.wins >= 50
          ? "Crown Bearer"
          : p.mates >= 5
            ? "King Hunter"
            : p.wins
              ? "Knight Errant"
              : "Squire",
      "realmTitle",
    );
    add(
      card,
      "p",
      p.rating +
        " Elo · " +
        p.games +
        " games · " +
        p.wins +
        " wins · " +
        p.draws +
        " draws · " +
        (p.games - p.wins - p.draws) +
        " losses",
    );
    const style =
      p.games < 5
        ? "Playstyle unlocks after five rated games."
        : p.mates * 2 >= p.games
          ? "King hunter · At least half of all games won by checkmate."
          : p.longGames * 2 >= p.games
            ? "Marathon player · At least half of games reached 40 moves."
            : p.fast * 2 >= p.games
              ? "Speed specialist · At least half of games were bullet or blitz."
              : "Deep thinker · Most games were rapid or classical.";
    add(card, "p", style);
    const trophies = panel();
    add(trophies, "h3", "Trophy cabinet");
    for (const award of p.medals)
      add(
        trophies,
        "span",
        "♛ " +
          award.month.slice(0, 7) +
          " · " +
          honor(award.place) +
          " #" +
          award.place,
        "medal",
      );
    for (const [name, count, min] of [
      ["First victory", p.wins, 1],
      ["Royal hunt", p.mates, 5],
      ["Endurance", p.longGames, 10],
      ["Century", p.games, 100],
    ]) {
      add(
        trophies,
        "span",
        (count >= min ? "★ " : "◇ ") +
          name +
          " · " +
          Math.min(count, min) +
          "/" +
          min,
        "medal" + (count >= min ? "" : " locked"),
      );
    }
    const timeline = panel();
    add(timeline, "h3", "Career timeline");
    const events = [
      [p.joined, "Joined the Academy"],
      [p.first, "First rated game"],
      [p.firstWin, "First rated victory"],
      ...p.medals.map((m) => [
        m.month,
        "Season of " + m.month.slice(0, 7) + " · #" + m.place,
      ]),
      [p.last, "Latest rated game"],
    ];
    for (const [date, label] of events
      .filter((x) => x[0])
      .sort((a, b) => a[0].localeCompare(b[0])))
      add(timeline, "p", date + "  ·  " + label, "chronicle");
  }
  async function load() {
    const id = ++seq;
    content.replaceChildren();
    message.textContent = "Updating…";
    try {
      const data = await request("realm", { handle: target });
      if (id !== seq) return;
      report = data;
      career();
      message.textContent = "Updated " + new Date().toLocaleTimeString();
    } catch {
      if (id === seq) {
        content.replaceChildren();
        message.textContent =
          "Could not load this view. Check your connection and refresh.";
      }
    }
  }
  function select(name=null) {
    target=name;
    load();
  }
  el("realmRefresh").onclick = () => load();
  window.addEventListener("visit", (e) => {
    if (e.detail === "career") load();
    else {
      seq++;
      target = null;
      report = null;
      content.replaceChildren();
    }
  });
  window.addEventListener("identityChanged", () => {
    if (!el("career").classList.contains("hidden")) select();
  });
  return (name) => {
    target = name;
    page("career");
  };
}
