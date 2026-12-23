import {onDashboard} from "./bindings218.js";
import {
  Chess,
  add,
  button,
  controls,
  el,
  events,
  field,
  link,
  mount,
  nav,
  paint,
  panel,
  root,
  sideName,
  savePGN,
} from "./ui68.js?v=125";
let version = 0,
  task = "library",
  offset = 0,
  reviewMode = false;
const area = () => root("creator");
export function leaveLessons() {
  version++;
}
onDashboard(()=>{
el("moderation68").onclick = () => {
  reviewMode = true;
  page("creator");
};
});
function parse(text) {
  if (text.length > 12000) throw Error("Use a shorter PGN.");
  const g = new Chess();
  try {
    g.loadPgn(text);
  } catch {
    throw Error("Check the PGN moves.");
  }
  const history = g.history({ verbose: true });
  if (
    !history.length ||
    history.length > 60 ||
    history[0].before !== new Chess().fen()
  )
    throw Error("Use 1 to 60 half-moves from the standard starting position.");
  return history;
}
function editor(parent) {
  const more = add(parent, "details");
  add(more, "summary", "Create a free lesson");
  add(
    more,
    "p",
    "Teach a line you know. Start from the normal chess position, choose the first move for the student and explain the idea. The opponent replies automatically.",
  );
  const form = add(more, "form", "", "block68"),
    title = field(form, "Lesson title", "input", 64),
    moves = field(form, "PGN main line", "textarea", 12000);
  moves.placeholder = "1. e4 e5 2. Nf3 Nc6 3. Bc4";
  const select = add(form, "select");
  select.setAttribute("aria-label", "First student move");
  const msg = add(form, "small");
  function choices() {
    select.replaceChildren();
    try {
      const line = parse(moves.value);
      line.forEach((m, i) =>
        select.add(
          new Option(
            "Start before " + (1 + (i >> 1)) + (i % 2 ? "… " : ". ") + m.san,
            i,
          ),
        ),
      );
      msg.textContent = "Only the main line will be included.";
    } catch (e) {
      msg.textContent = e.message;
    }
  }
  moves.onchange = choices;
  const prompt = field(form, "Question for the student", "textarea", 350),
    explanation = field(form, "Explanation after solving", "textarea", 700);
  for (const n of [title, moves, prompt, explanation]) n.required = true;
  title.minLength = 3;
  prompt.minLength = explanation.minLength = 8;
  add(
    form,
    "small",
    "Submit your own teaching text without contact details or private game information. Once approved, the lesson and your player name are public and free to play.",
  );
  const nonce = crypto.randomUUID(),
    preview = add(form, "div", "", "preview68");
  button(form, "Preview sequence", () => {
    const h = parse(moves.value);
    if (!select.options.length) choices();
    preview.replaceChildren();
    add(preview, "strong", title.value);
    add(preview, "p", prompt.value);
    h.slice(+select.value).forEach((m, i) =>
      add(preview, "small", (i % 2 ? "Reply · " : "Student · ") + m.san),
    );
    add(preview, "p", explanation.value);
  });
  const send = add(form, "button", "Submit for approval", "primary");
  send.type = "submit";
  const status = add(form, "p");
  status.setAttribute("role", "status");
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (send.disabled) return;
    send.disabled = true;
    try {
      const line = parse(moves.value).map((m) => m.lan);
      if (!select.options.length) choices();
      await events("submit", {
        nonce,
        line,
        start: +select.value,
        title: title.value.trim(),
        prompt: prompt.value.trim(),
        explanation: explanation.value.trim(),
      });
      await library("mine");
    } catch (e) {
      status.textContent = e.message;
      send.disabled = false;
    }
  };
}
async function library(mode = "library", skip = 0, id = null) {
  const ticket = ++version,
    r = area();
  task = mode;
  offset = skip;
  r.textContent = "Loading lessons…";
  try {
    const data = await events(mode, id ? { id } : { offset: skip });
    if (ticket !== version) return;
    if (!Array.isArray(data.items)) throw Error("Lessons are unavailable.");
    r.replaceChildren();
    const head = panel(r),
      tabs = controls(head);
    button(tabs, "Free lessons", () => library(), mode === "library");
    if (data.named)
      button(tabs, "My lessons", () => library("mine"), mode === "mine");
    if (data.admin)
      button(
        tabs,
        "Review queue",
        () => library("moderate"),
        mode === "moderate",
      );
    if (data.named) editor(head);
    else {
      add(
        head,
        "small",
        "Everyone can study published lessons. Sign in and choose a player name to submit one.",
      );
      nav(head, "Account", "account");
    }
    if (mode === "lesson" && data.items.length)
      return study(data.items[0], data);
    if (!data.items.length)
      add(
        head,
        "p",
        mode === "moderate"
          ? "No submissions awaiting review."
          : mode === "mine"
            ? "No submitted lessons yet."
            : mode === "lesson"
              ? "This lesson is unavailable."
              : "No community lessons published yet.",
      );
    nav(head, "Classic master games", "study");
    for (const lesson of data.items.slice(0, 12)) {
      const box = panel(r);
      add(box, "small", lesson.handle + " · " + lesson.status);
      add(box, "h3", lesson.title);
      add(box, "p", lesson.prompt);
      button(
        box,
        mode === "moderate" ? "Inspect lesson" : "Play lesson",
        () => study(lesson, data),
        true,
      );
      if (lesson.mine && ["published", "pending"].includes(lesson.status))
        button(box, "Withdraw", async () => {
          if (
            !confirm("Withdraw this lesson? Its public link will stop working.")
          )
            return;
          await events("withdraw", { id: lesson.id });
          if (version === ticket) await library("mine");
        });
    }
    const bar = controls(r);
    if (skip) button(bar, "Previous", () => library(mode, skip - 12));
    if (data.items.length > 12)
      button(bar, "Next", () => library(mode, skip + 12));
  } catch (e) {
    if (ticket === version) {
      r.replaceChildren();
      add(r, "p", e.message);
      button(r, "Retry", () => library(mode, skip, id));
      nav(r, "Study library", "study");
    }
  }
}
function study(item, viewer) {
  const ticket = ++version,
    ui = mount("creator"),
    g = new Chess();
  const back = () => library(task === "lesson" ? "library" : task, offset);
  add(ui.right, "small", item.handle + " · " + item.status);
  add(ui.right, "h3", item.title);
  add(ui.right, "p", item.prompt);
  const status = add(ui.right, "p");
  status.setAttribute("role", "status");
  const help = controls(ui.right),
    answer = add(ui.right, "div");
  let ply = 0,
    assisted = false;
  for (const move of item.line.slice(0, item.start_ply)) {
    g.move(move);
    ply++;
  }
  const side = g.turn();
  function render() {
    const done = ply === item.line.length;
    ui.turn.textContent = done
      ? "Lesson complete"
      : sideName(g.turn()) + " to move";
    paint(
      ui,
      g,
      side === "b",
      done
        ? null
        : (m) => {
            if (m.lan !== item.line[ply]) {
              status.textContent = m.san + " is legal. Try the author’s line.";
              render();
              return;
            }
            g.move(m.lan);
            ply++;
            if (ply < item.line.length) {
              const reply = g.move(item.line[ply++]);
              status.textContent = "Correct · Reply " + reply.san;
            }
            render();
          },
    );
    if (done) {
      help.replaceChildren();
      status.textContent = assisted ? "Line revealed" : "Line completed";
      add(answer, "strong", "The idea");
      add(answer, "p", item.explanation);
      add(answer, "p", g.history().join(" "));
      button(answer, "Try again", () => study(item, viewer));
      savePGN(answer, g, "Creator-lesson");
    }
  }
  button(help, "Hint", () => {
    assisted = true;
    status.textContent = "Move the piece on " + item.line[ply].slice(0, 2);
  });
  button(help, "Show line", () => {
    assisted = true;
    while (ply < item.line.length) g.move(item.line[ply++]);
    render();
  });
  button(ui.right, "Back to lessons", back);
  const update = async (op) => {
    await events(op, { id: item.id });
    if (version === ticket) await back();
  };
  if (item.status === "published") {
    link(
      ui.right,
      "Share lesson",
      new URL("./?lesson=" + item.id, location.href).href,
      "Play this free lesson at Grandmaster Academy.",
    );
    if (viewer.named && !item.mine) {
      const report = add(ui.right, "details");
      add(report, "summary", "Report lesson");
      const reason = field(report, "Reason", "textarea", 500),
        nonce = crypto.randomUUID();
      button(report, "Send report", async () => {
        if (reason.value.trim().length < 5) throw Error("Provide more detail.");
        await events("report_lesson", {
          id: item.id,
          body: reason.value,
          nonce,
        });
        report.textContent = "Report sent to the academy.";
      });
    }
    if (viewer.admin)
      button(ui.right, "Remove publication", () => {
        if (confirm("Remove this public lesson?")) return update("remove");
      });
  }
  if (viewer.admin && item.status === "pending") {
    const check = panel(ui.right),
      copy = new Chess();
    for (const m of item.line) copy.move(m);
    add(check, "strong", "Private moderation");
    add(check, "p", copy.history().join(" "));
    add(check, "p", item.explanation);
    button(
      check,
      "Approve and publish",
      () => {
        if (confirm("Publish the lesson for all visitors?"))
          return update("approve");
      },
      true,
    );
    button(check, "Decline", () => update("decline"));
  }
  render();
}
export function lessons(id) {
  const tab = id ? "lesson" : reviewMode ? "moderate" : "library";
  reviewMode = false;
  return library(tab, 0, id);
}
