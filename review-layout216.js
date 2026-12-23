import { installReviewPgn } from "./pgn123.js?v=216";
import { checked } from "./position216.js";

export function mount() {
  const template = document.createElement("template");
  template.innerHTML = `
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
              <button id="fromReview71" title="Create a study from this game"><svg viewBox="0 0 24 24"><path d="M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15"/></svg>Study</button>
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
            <div id="review140" class="row140"><button id="explain140">Ask coach</button><button id="reviewAnalysis144">Analyze position</button><button id="reviewExplorer144">Position explorer</button><button id="pin140">Save position</button></div>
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
`;
  const layout = template.content.firstElementChild;
  document.getElementById("reviewWorkspace").prepend(layout);
  installReviewPgn(checked);
  window.dispatchEvent(new Event("reviewLayoutReady"));
  return layout;
}
