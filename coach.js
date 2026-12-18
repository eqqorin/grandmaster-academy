(() => {
  const E = (id) => document.getElementById(id),
    key = "gm-coach-v1";
  const read = (k) => {
    try {
      return JSON.parse(localStorage.getItem(k) || "{}") || {};
    } catch {
      return {};
    }
  };
  let s = read(key);
  const day = () => new Date().toLocaleDateString("en-CA");
  const skills = [
    "Opening principles",
    "Tactical awareness",
    "Calculation",
    "Endgame technique",
    "Positional understanding",
  ];
  const questions = [
    [
      0,
      "Which opening goal is usually most useful?",
      [
        "Move the same knight repeatedly",
        "Develop pieces and contest the center",
        "Push every flank pawn",
      ],
      1,
      "Development and central control help your pieces cooperate.",
    ],
    [
      0,
      "Why castle early in many open positions?",
      [
        "King safety and rook activation",
        "To gain a pawn automatically",
        "To prevent all checks",
      ],
      0,
      "Castling often improves king safety and connects your pieces.",
    ],
    [
      1,
      "A knight attacks the king and queen simultaneously. What is this?",
      ["Pin", "Fork", "Skewer"],
      1,
      "A fork attacks multiple targets at once.",
    ],
    [
      1,
      "Before capturing a free-looking pawn, what should you check?",
      [
        "Only your own next attack",
        "The opponent’s checks, captures and threats",
        "Whether the pawn is on a dark square",
      ],
      1,
      "Look for forcing replies before committing.",
    ],
    [
      2,
      "You see a promising check. What comes next?",
      [
        "Play it immediately",
        "Calculate the opponent’s strongest legal reply",
        "Assume the opponent retreats",
      ],
      1,
      "Calculate against the strongest defense, not the reply you hope for.",
    ],
    [
      2,
      "Which sequence is a useful calculation habit?",
      [
        "Candidate moves, replies, resulting position",
        "Move randomly, then review",
        "Count only your own threats",
      ],
      0,
      "Compare candidate moves and their consequences.",
    ],
    [
      3,
      "Can a lone king and bishop force mate against a lone king?",
      ["Yes", "No", "Only with White"],
      1,
      "King and bishop alone cannot force checkmate.",
    ],
    [
      3,
      "What is stalemate?",
      [
        "King in check with no legal moves",
        "No legal move while not in check",
        "Any repeated position",
      ],
      1,
      "Stalemate is a draw.",
    ],
    [
      4,
      "What is an open file?",
      [
        "A file with no pawns",
        "A file with only white pawns",
        "A file with a king",
      ],
      0,
      "Open files are often useful for rooks.",
    ],
    [
      4,
      "What generally makes a passed pawn valuable?",
      [
        "No enemy pawn can stop it from the same or adjacent file",
        "It cannot be captured",
        "It always promotes next move",
      ],
      0,
      "A passed pawn can advance without an opposing pawn blocking or capturing it from ahead.",
    ],
  ];
  let i = 0,
    answers = [],
    locked = false;
  const save = () => {
    try {
      localStorage.setItem(key, JSON.stringify(s));
    } catch {
      E("coachNotice").textContent =
        "Storage unavailable; progress may not persist.";
    }
  };
  const node = (tag, t) => {
    let n = document.createElement(tag);
    n.textContent = t;
    return n;
  };
  function metrics() {
    let a = Object.values(read("gm-academy-v1")),
      b = Object.values(read("gm-catalog-progress")),
      t = Object.values(read("gm-tactics-v3"));
    return {
      open:
        a.filter((x) => x.level > 0).length +
        b.filter((x) => x.level > 0).length,
      tac: t.filter((x) => x.clean).length,
      attempt: a.reduce((n, x) => n + (x.attempts || 0), 0),
    };
  }
  function render() {
    let m = metrics(),
      score = s.assessment || [],
      xp =
        window.academyScore?.().xp ??
        m.open * 25 + m.tac * 30 + (score.length ? 50 : 0),
      rank =
        xp >= 1500
          ? "Strategist"
          : xp >= 750
            ? "Knight"
            : xp >= 250
              ? "Scholar"
              : "Apprentice";
    E("coachStats").replaceChildren();
    for (let [v, l] of [
      [rank, "Academy rank"],
      [xp, "Achievement XP"],
      [m.open, "Lines recalled"],
      [m.tac, "Clean tactical solves"],
    ]) {
      let d = node("div", "");
      d.className = "panel stat";
      d.append(node("strong", v), node("small", l));
      E("coachStats").append(d);
    }
    E("coachSkills").replaceChildren();
    skills.forEach((name, j) => {
      let p = node(
        "p",
        name +
          " — " +
          (score.length
            ? score[j] + "/2 concept questions correct"
            : "Not assessed"),
      );
      E("coachSkills").append(p);
    });
    if (s.daily?.day !== day()) {
      let weakest = score.length ? score.indexOf(Math.min(...score)) : 0;
      s.daily = { day: day(), base: m, weakest };
      save();
    }
    let d = s.daily;
    E("coachMission").replaceChildren();
    let items = [
      ["Recall a new opening line", m.open > d.base.open, "review"],
      ["Solve a new tactical puzzle cleanly", m.tac > d.base.tac, "tactics"],
      [
        "Practice your focus: " + skills[d.weakest],
        false,
        ["library", "tactics", "arena", "arena", "course"][d.weakest],
      ],
    ];
    for (let [label, done, target] of items) {
      let b = node("button", (done ? "✓ " : "") + label);
      b.style.cssText = "display:block;width:100%;text-align:left;margin:8px 0";
      b.onclick = () => page(target);
      E("coachMission").append(b);
    }
    E("coachNotice").textContent =
      "XP reflects recorded achievements, not Elo. Daily goals use new clean solves and recalled lines.";
  }
  function quiz() {
    let q = questions[i];
    E("coachQuiz").replaceChildren(
      node("small", `Question ${i + 1} of ${questions.length}`),
      node("h3", q[1]),
    );
    q[2].forEach((a, j) => {
      let b = node("button", a);
      b.style.cssText = "display:block;width:100%;text-align:left;margin:8px 0";
      b.onclick = () => {
        if (locked) return;
        locked = true;
        answers.push(j === q[3]);
        E("coachQuiz")
          .querySelectorAll("button")
          .forEach((x) => (x.disabled = true));
        E("coachQuiz").append(
          node("p", (j === q[3] ? "Correct. " : "Incorrect. ") + q[4]),
        );
        let n = node(
          "button",
          i === questions.length - 1 ? "See results" : "Next question",
        );
        n.onclick = () => {
          i++;
          locked = false;
          if (i < questions.length) quiz();
          else {
            s.assessment = skills.map(
              (_, k) =>
                answers.filter((a, j) => a && questions[j][0] === k).length,
            );
            window.reward?.("assessment");
            delete s.daily;
            save();
            E("coachQuiz").replaceChildren(
              node(
                "p",
                "Assessment complete. Your daily focus has been updated.",
              ),
            );
            render();
          }
        };
        E("coachQuiz").append(n);
      };
      E("coachQuiz").append(b);
    });
  }
  E("coachStart").onclick = () => {
    i = 0;
    answers = [];
    locked = false;
    quiz();
  };
  document.querySelectorAll("nav button").forEach((b) =>
    b.addEventListener("click", () => {
      if (b.dataset.page === "coach") render();
    }),
  );
  render();
})();
