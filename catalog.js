(() => {
  const E = (id) => document.getElementById(id),
    keys = [
      "gm-academy-v1",
      "gm-tactics-v3",
      "gm-daily-plan",
      "gm-catalog-progress",
      "gm-coach-v1",
    ];
  const tasks = [
    "10 min opening recall",
    "15 min tactics",
    "10 min endgame practice",
    "20 min slow game",
    "5 min review mistakes",
  ];
  let d = {};
  try {
    d = JSON.parse(localStorage.getItem(keys[2]) || "{}");
  } catch {}
  function plan() {
    let day = new Date().toLocaleDateString();
    if (d.day !== day) d = { day, done: [] };
    E("dailyplan").replaceChildren();
    tasks.forEach((t, i) => {
      let l = document.createElement("label");
      l.style.display = "block";
      l.style.padding = "12px 0";
      let c = document.createElement("input");
      c.type = "checkbox";
      c.checked = !!d.done[i];
      c.onchange = () => {
        d.done[i] = c.checked;
        localStorage.setItem(keys[2], JSON.stringify(d));
      };
      l.append(c, " " + t);
      E("dailyplan").append(l);
    });
  }
  plan();
  E("planreset").onclick = () => {
    d.done = [];
    localStorage.setItem(keys[2], JSON.stringify(d));
    plan();
  };
  let catalog = [];
  function show(limit = 80) {
    let q = E("catquery").value.toLowerCase();
    let hits = catalog.filter((x) =>
      (x.eco + " " + x.name).toLowerCase().includes(q),
    );
    E("catstatus").textContent =
      hits.length +
      " matching lines · " +
      new Set(catalog.map((x) => x.eco)).size +
      " ECO codes loaded";
    E("catresults").replaceChildren();
    hits.slice(0, limit).forEach((x) => {
      let p = document.createElement("div");
      p.className = "panel";
      let b = document.createElement("b");
      b.textContent = x.eco + " · " + x.name;
      let m = document.createElement("p");
      m.textContent = x.pgn;
      let train = document.createElement("button");
      train.textContent = "Train this opening";
      const launch = () => {
        if (typeof window.catalogTrain !== "function") {
          E("catstatus").textContent =
            "Chess trainer is not ready. Check your internet connection and reload the page.";
          E("catstatus").scrollIntoView({ block: "center" });
          return;
        }
        window.catalogTrain(x, catalog);
      };
      train.onclick = (e) => {
        e.stopPropagation();
        launch();
      };
      p.onclick = launch;
      p.style.cursor = "pointer";
      p.tabIndex = 0;
      p.setAttribute("role", "button");
      p.onkeydown = (e) => {
        if (e.target === p && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          launch();
        }
      };
      p.append(b, m, train);
      E("catresults").append(p);
    });
    if (hits.length > limit) {
      const more = document.createElement("button");
      more.textContent = "Show 80 more";
      more.onclick = () => show(limit + 80);
      E("catresults").append(more);
    }
  }
  E("catquery").oninput = () => show();
  E("catload").onclick = async () => {
    E("catstatus").textContent = "Loading reference data…";
    try {
      let chunks = await Promise.all(
        "abcde".split("").map(async (c) => {
          let r = await fetch("./assets/" + c + ".tsv");
          if (!r.ok) throw Error("Dataset unavailable");
          return r.text();
        }),
      );
      catalog = chunks.flatMap((t) =>
        t
          .trim()
          .split(/\r?\n/)
          .slice(1)
          .map((l) => {
            let [eco, name, pgn] = l.split("\t");
            return { eco, name, pgn };
          }),
      );
      show();
    } catch (e) {
      E("catstatus").textContent =
        "Catalog unavailable. Check internet and retry.";
    }
  };
})();
