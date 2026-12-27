import '../gm-stockfish.js';
// Use the real Game Review engine and controls without booting account features.
// Only static markup is inserted here. The supplied PGN goes into a text field.
import "../mate.js?v=123";

const el = id => document.getElementById(id);
const template = `<section id="gameReview" data-temporary-review aria-label="Game review" hidden>
  <div class="head70">
    <h2>Game review</h2>
    <label><span>My side</span> <select aria-label="My side" id="trainingSide"><option value="w">White</option><option value="b">Black</option></select></label>
    <button id="edit70" aria-controls="reviewSetup" aria-expanded="false" hidden>Engine, depth &amp; PGN</button>
    <button id="reviewStop" hidden disabled>Stop</button>
  </div>
  <div class="panel" id="reviewSetup">
    <label for="reviewPGN">Annotated sample game (PGN)</label>
    <textarea id="reviewPGN" aria-label="Game review PGN" rows="5" readonly spellcheck="false"></textarea>
    <div class="controls">
      <label>Stockfish 19 <select id="reviewEngine132" autocomplete="off" aria-describedby="engineHelp132"><option value="lite" selected>Lite · 1.9 MB</option><option value="full">Full · 99 MB</option></select></label>
      <label>Engine depth <select id="depth"><option value="8" selected>Quick · 8</option><option value="12">Standard · 12</option><option value="16">Deep · 16</option><option value="18">Extended · 18</option></select></label>
      <label>Stockfish lines <select id="reviewLines123"></select></label>
      <button class="primary" id="reviewStart">Analyze game</button>
    </div>
    <small id="engineHelp132">Stockfish 19 Lite runs on this device.</small>
    <small>Positive scores favor White. The engine runs on your device. Your analysis stays in this tab.</small>
  </div>
  <p id="reviewStatus" role="status" aria-live="polite"></p>
  <div id="reviewWorkspace" hidden>
    <div class="layout70">
      <div id="stage70">
        <div class="player70" id="top70"></div>
        <div class="position70">
          <div class="frame70">
            <div id="reviewBoard" class="board" role="group" aria-label="Reviewed position"></div>
            <svg id="arrow70" viewBox="0 0 800 800" aria-hidden="true"><path/></svg>
          </div>
          <div id="meter70" role="button" tabindex="0" title="Compare evaluation before and after the move"><div></div><span></span></div>
        </div>
        <div class="player70" id="bottom70"></div>
        <div class="steps70">
          <button id="first71" aria-label="Starting position" title="Starting position"><svg viewBox="0 0 24 24"><path d="M4 5v14M12 6l-6 6 6 6M20 6l-6 6 6 6"/></svg></button>
          <button id="reviewPrev" aria-label="Previous move" title="Previous move"><svg viewBox="0 0 24 24"><path d="M16 4l-8 8 8 8"/></svg></button>
          <button id="reviewNext" aria-label="Next move" title="Next move"><svg viewBox="0 0 24 24"><path d="M8 4l8 8-8 8"/></svg></button>
          <button id="last71" aria-label="Last move" title="Last move"><svg viewBox="0 0 24 24"><path d="M20 5v14M4 6l6 6-6 6M12 6l6 6-6 6"/></svg></button>
        </div>
        <div class="dock71">
          <button id="eval71" aria-label="Evaluation bar" aria-pressed="true"><span aria-hidden="true" class="switch71"></span><span id="score70"></span></button>
          <button id="flip70" aria-label="Flip board"><svg viewBox="0 0 24 24"><path d="M2 8h19l-5-5m6 13H3l5 5"/></svg>Flip</button>
          <button id="filters71" aria-label="Move filters" title="Move filters" aria-controls="reviewSummary" aria-expanded="true"><svg viewBox="0 0 24 24"><path d="M3 6h18M6 12h12M9 18h6"/></svg></button>
        </div>
      </div>
      <div class="sheet70">
        <div id="analysis70" aria-live="polite">
          <div class="reading70"><strong id="reviewPosition"></strong></div>
          <p id="reason70"></p>
          <div id="compare70" role="group" aria-label="Compare moves">
            <button id="before70">Before</button>
            <button id="played70"></button>
            <button id="reviewAlternative"></button>
          </div>
        </div>
        <div id="consequence85" hidden></div>
        <section id="turn85" hidden></section>
        <div id="reviewSummary" role="group" aria-label="Filter moves">
          <button data-filter="All">All <strong>0</strong></button>
          <button data-filter="Blunder">Blunders <strong>0</strong></button>
          <button data-filter="Mistake">Mistakes <strong>0</strong></button>
          <button data-filter="Inaccuracy">Inaccuracies <strong>0</strong></button>
        </div>
        <div class="columns70" aria-hidden="true"><span>#</span><span>White</span><span>Black</span></div>
        <div id="reviewRows" role="group" aria-label="Reviewed moves"></div>
        <details id="alts84" class="fold78" hidden><summary>Candidate lines</summary><div></div></details>
        <details id="line70"><summary>Engine line</summary><p id="variation70"></p><p id="note70"></p></details>
      </div>
    </div>
    <section id="trainSummary" aria-label="Review highlights" hidden>
      <article class="panel" id="results94">
        <h3>Game accuracy</h3>
        <div id="both84"></div>
        <details class="fold78" hidden id="performance84">
          <summary>Missed opportunities</summary>
          <div id="missed84"></div>
          <small>Accuracy estimates use evaluation loss at the chosen depth, not an Elo or skill estimate.</small>
        </details>
      </article>
      <article class="panel" id="practice94">
        <span class="eyebrow94">Practice</span>
        <h3 id="skill94">Find the final move</h3>
        <p id="accuracy66"></p>
        <button id="retryReview" class="primary">Replay a turning point</button>
      </article>
    </section>
  </div>
</section>`;

let ready;
let generation = 0;

async function initialize() {
  const host = el("reviewHost");
  host.innerHTML = template;
  // These names normally come from the signed-in opening trainer.
  window.openingPieceNames = {k:"king", q:"queen", r:"rook", b:"bishop", n:"knight", p:"pawn"};
  for (let i = 1; i <= 10; i++) el("reviewLines123").add(new Option(String(i), String(i)));
  await import("../review.js?v=239");

  window.addEventListener("review66", () => {
    if (el("gameReview").hidden) return;
    const result = el("trainingSide").dataset.result;
    el("accuracy66").textContent = result === "1/2-1/2"
      ? "Return to the last position and find the move that allows a draw by repetition."
      : "Return to the last position and find checkmate in one as " + (result === "1-0" ? "White." : "Black.");
    el("trainSummary").hidden = false;
  });
  el("retryReview").onclick = () => window.dispatchEvent(new CustomEvent("reviewPractice134"));
}

export async function startReview(pgn) {
  if (typeof pgn !== "string" || !pgn.trim()) throw Error("Game unavailable.");
  const attempt = ++generation;
  await (ready ??= initialize());
  if (attempt !== generation) return;
  window.dispatchEvent(new Event("discardReview134"));
  el("trainingSide").value = "w";
  el("depth").value = "8";
  el("reviewLines123").value = "1";
  el("reviewPGN").value = pgn;
  el("gameReview").hidden = false;
  el("reviewStart").click();
}

export function stopReview() {
  // Cancel even when the user leaves before the engine module finishes loading.
  generation++;
  const panel = el("gameReview");
  if (!panel) return;
  panel.hidden = true;
  window.dispatchEvent(new Event("discardReview134"));
  for (const id of ["top70", "bottom70", "both84", "missed84", "reason70", "variation70", "consequence85"]) {
    el(id).replaceChildren();
  }
}
