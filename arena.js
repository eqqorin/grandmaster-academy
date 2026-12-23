import { probeScore, replyBand } from "./adaptive172.js";
import {legalPosition} from "./engine140.js";
import { mountPracticeEntry } from "./practice-entry167.js?v=173";
import { choosePracticeMove } from "./practice-bot139.js?v=177";
import { practiceSnapshot, uciPosition, restorePractice } from "./practice-history177.js";
import { liveInput } from "./live-input.js?v=117";
import { recordPuzzle99, starterHistory99 } from "./puzzle-log99.js?v=170";
import { ideaFor } from "./move-coach.js?v=176";
import {premoves} from "./premove.js?v=139";
function squareLabel(s, p) {
  const names = {p:"pawn",n:"knight",b:"bishop",r:"rook",q:"queen",k:"king"};
  return s + (p ? " " + (p.color === "w" ? "White " : "Black ") + names[p.type] : " empty");
}
const el = (x) => document.getElementById(x);
try {
  const { Chess } = await import("./assets/chess.mjs");
  window.AcademyRules = Chess;
  const enginePath="./assets/sf19/stockfish-19-lite-single.js";
  let worker = null, deadline,
    request = 0;
  // Only a completed, identified UCI engine is reusable. A cancelled
  // search is terminated so a late bestmove can never play in a new game.
  let idleEngine=null, retireEngine;
  function dropIdle(){
    clearTimeout(retireEngine);
    idleEngine?.terminate();
    idleEngine=null;
  }
  function stopEngine(){
    dropIdle();
    cancelSearch();
  }
  function cancelSearch() {
    request++;
    clearTimeout(deadline);
    if (worker) {
      worker.terminate();
      worker = null;
    }
  }
  const adaptive=()=>el("amode").value==="adaptive";
  const pace=el("pace172");
  function describePace(note){
    if(!pace)return;
    pace.hidden=!adaptive()||practiceLocked();
    pace.textContent=pace.hidden?'':note;
  }
  function engineSearch(fen, playMove) {
    if(practiceLocked())return;
    cancelSearch();
    const token=request, warm=!!idleEngine;
    clearTimeout(retireEngine);
    el("engineinfo").textContent = warm ? "Stockfish is thinking…" : "Loading Stockfish 19 Lite…";
    try {
      const positionCommand=uciPosition(practiceSnapshot(fen,played));
      const w=worker=idleEngine || new Worker(enginePath);
      idleEngine=null;
      const adjust=playMove && adaptive();
      let identified=warm,probing=adjust,cp=null,skill=adjust?20:playMove?el("strength").value:20;
      if(adjust)describePace("Choosing the challenge for this position…");
      function configure(){
        w.postMessage("setoption name Skill Level value " + skill);
        w.postMessage("isready");
      }
      w.onerror = w.onmessageerror = () => {
        if (token === request) {
          stopEngine();
          if(adjust)describePace("Engine unavailable. Restart or choose a different opponent.");
          el("engineinfo").textContent =
            "Stockfish 19 Lite is unavailable. Retry or select another opponent.";
        }
      };
      deadline=setTimeout(w.onerror,60000);
      w.onmessage = (e) => {
        if (token !== request) return;
        if (practiceLocked())return stopEngine();
        let line = String(e.data).trim();
        if(line==="id name Stockfish 19 Lite WASM")identified=true;
        if (line === "uciok") {
          if(!identified)return w.onerror();
          configure();
        }
        if (line === "readyok") {
          clearTimeout(deadline);
          deadline=setTimeout(w.onerror,15000);
          w.postMessage(positionCommand);
          w.postMessage(probing?"go depth 8 movetime 250":"go movetime " + (playMove ? 700 : 1800));
        }
        // The probe only selects a band. Its best move must never reach the board.
        if(probing){
          cp=probeScore(line,cp);
          if(line.startsWith("bestmove ")){
            if(g.fen()!==fen || !adaptive() || !bot())return stopEngine();
            const band=replyBand(cp);
            probing=false;
            skill=band.skill;
            describePace(band.note+" before the reply · Skill "+skill+"/20");
            configure();
          }
          return;
        }
        let score = line.match(/score (cp|mate) (-?\d+)/);
        if (score) {
          let v = Number(score[2]) * (fen.split(" ")[1] === "w" ? 1 : -1);
          el("engineinfo").textContent =
            score[1] === "mate"
              ? "Mate score (White perspective): " + v
              : "White evaluation: " + (v / 100).toFixed(2);
          el("enginebar").firstElementChild.style.width =
            (score[1] === "mate"
              ? v > 0
                ? 100
                : 0
              : 50 + 45 * Math.tanh(v / 400)) + "%";
        }
        if (line.startsWith("bestmove ")) {
          if(g.fen()!==fen || window.inMatch)return stopEngine();
          const m=line.split(" ")[1];
          const best=g.moves({square:m.slice(0,2),verbose:true}).find(x=>x.lan===m);
          el("engineinfo").textContent += (playMove?" · Computer move: ":" · Best move: ") + (best?.san || m);
          if (best && !playMove) {
            for (const b of el("aboard").children)
              if ([best.from, best.to].includes(b.dataset.square))
                b.style.boxShadow = "inset 0 0 0 4px #e7c47b";
          }
          clearTimeout(deadline);
          request++;
          worker=null;
          w.onmessage=null;
          w.onerror=w.onmessageerror=()=>{if(idleEngine===w)dropIdle()};
          idleEngine=w;
          retireEngine=setTimeout(dropIdle,30000);
          if(playMove && best)play(best);
        }
      };
      if(warm)configure();
      else w.postMessage("uci");
    } catch (e) {
      stopEngine();
      if(adaptive())describePace("Engine unavailable. Restart or choose a different opponent.");
      el("engineinfo").textContent = "Engine unavailable: " + e.message;
    }
  }
  const pre=premoves(el("aboard"));
  let comeback=null;
  function clearChallenge(){
    comeback=null;
    el("duel85").hidden=true;
    el("arena").classList.remove("challenge85");
    for(const id of ["amode","aside","apos","strength","pgnin"])el(id).disabled=false;
  }
  window.arena85=(fen,side,challenge=null)=>{
    if(window.inMatch)return;
    const pos=new Chess(fen);
    if(pos.turn()!==side||pos.isGameOver())return;
    if(!g.isGameOver()&&played.length&&!confirm("Replace the current practice position?"))return;
    window.practiceFen(fen);
    if(challenge){
      comeback={fen,side,theme:challenge.theme};
      el("strength").value="5";
      el("duel85").hidden=false;
      el("duel85").textContent="Comeback Challenge · Win or draw against Stockfish · Medium";
      el("arena").classList.add("challenge85");
      for(const id of ["amode","aside","apos","strength","pgnin"])el(id).disabled=true;
      el("learnPanel").open=false;
      draw();
    }
  };
  // chess.js history() unwinds and replays the entire game. Mirror the
  // confirmed moves for rendering, leaving chess.js in charge of the rules.
  let g = new Chess(), played = [], choices = [], scrollFrame,
    sel = "",
    flip = false,
    pending = [],
    timer;
  const bot = () =>
    el("amode").value !== "free" && g.turn() !== el("aside").value;
  const bosses={raider:["The Raider","Aggressive checks and captures"],guardian:["The Guardian","King safety and defensive exchanges"],strategist:["The Strategist","Central control and development"],trickster:["The Trickster","Knight activity and tactical threats"]};
  for(const [id,[name,desc]] of Object.entries(bosses))el("amode").add(new Option(name+" — "+desc,"boss-"+id));
  const boss=()=>bosses[el("amode").value.slice(5)] && el("amode").value.startsWith("boss-") ? el("amode").value.slice(5):null;
  let bossEligible=false;
  const sim = () => el("amode").value === "sim";
  // A suspended page or live match may interrupt a bot turn. Resume only
  // that same turn, never a discarded game or a previous player's search.
  let pausedTurn;
  function pauseTurn(){
    const pendingBot=bot() && !announced && (!sim() || worker || pausedTurn===request);
    stopEngine();
    clearTimeout(timer);
    pausedTurn=pendingBot ? request : undefined;
  }
  function resumeTurn(){
    if(pausedTurn!==request || window.inMatch)return;
    pausedTurn=undefined;
    schedule();
  }

  window.addEventListener("identityChanged",stopEngine);
  window.addEventListener("pagehide",pauseTurn);

  let variations = [],
    replyFen = "",
    suggestion = null;
  function clearComparison() {
    variations = [];
    replyFen = "";
    suggestion = null;
    el("responses").replaceChildren();
    el("resample").hidden = true;
    el("simStatus").textContent = "Make a move to compare counters.";
    el("engineinfo").textContent = practiceLocked() ? "Practice paused." : "No evaluation for this position.";
    el("enginebar").firstElementChild.style.width = "50%";
  }
  function compare(exclude = null) {
    if (practiceLocked() || !sim() || replyFen !== g.fen() || !variations.length) return;
    const rating = Number(el("elo").value);
    // Sample by engine rank and score loss. The scale is illustrative, not fitted to games.
    const strength = (rating - 400) / 2200;
    const best = variations[0];
    const weights = variations.map(({ score }, i) =>
      variations[i] === exclude
        ? 0
        : Math.exp(
            -i * (0.08 + 4 * strength ** 3) -
              Math.max(0, best.score - score) /
                (12 + 450 * (1 - strength) ** 3),
          ),
    );
    let roll = Math.random() * weights.reduce((sum, n) => sum + n, 0);
    const sample = variations.find((_, i) => (roll -= weights[i]) <= 0) || best;
    const side = g.turn() === "w" ? "White" : "Black";
    el("responses").replaceChildren();
    el("resample").hidden = variations.length < 2;
    el("resample").onclick = () => compare(sample);
    el("simStatus").textContent =
      side +
      " to move. " +
      (variations.length === 1
        ? "One reply evaluated. "
        : sample === best
          ? "The simulation picked the engine’s top move. "
          : "") +
      "Select a reply to play it.";
    for (const choice of new Set([sample, best])) {
      const [move, answer, ...rest] = choice.moves;
      const button = document.createElement("button");
      const label =
        choice === sample
          ? (exclude ? "Alternative" : rating + " Elo") +
            (choice === best ? " · Stockfish best" : "")
          : "Stockfish best";
      const heading = document.createElement("strong");
      heading.textContent =
        label + " · " + move.san + " (" + move.from + " → " + move.to + ")";
      const line = document.createElement("span");
      line.textContent = answer
        ? "Your counter: " +
          answer.san +
          (rest.length ? " · Then " + rest.map((m) => m.san).join(" ") : "")
        : move.san.endsWith("#")
          ? "Checkmate"
          : "No continuation available";
      const evaluation = document.createElement("span");
      evaluation.textContent = side + " evaluation · " + choice.display;
      button.append(heading, line, evaluation);
      const position = replyFen;
      button.onclick = () => {
        if (practiceLocked() || !sim() || position !== g.fen() || !bot()) return;
        if(play(move))return;
        if (!g.isGameOver()) {
          suggestion = answer;
          el("simStatus").textContent =
            side +
            " played " +
            move.san +
            ". " +
            (answer
              ? "Suggested counter: " +
                answer.san +
                " (" +
                answer.from +
                " → " +
                answer.to +
                ")."
              : "Your move.");
          draw();
        }
      };
      el("responses").append(button);
    }
  }
  function simulate() {
    if(practiceLocked())return;
    stopEngine();
    clearComparison();
    const token = request,
      fen = g.fen(),
      lines = new Map();
    el("simStatus").textContent = "Stockfish is comparing replies…";
    function fail() {
      if (token !== request) return;
      stopEngine();
      el("simStatus").textContent =
        "Analysis unavailable. Retry or undo your move.";
      const retry = document.createElement("button");
      retry.textContent = "Retry analysis";
      retry.onclick = simulate;
      el("responses").replaceChildren(retry);
    }
    try {
      const position=practiceSnapshot(fen,played),positionCommand=uciPosition(position);
      const w = (worker = new Worker(enginePath));
      deadline = setTimeout(fail, 60000);
      w.onerror = w.onmessageerror = fail;
      let identified=false;
      w.onmessage = ({ data }) => {
        if (token !== request || g.fen() !== fen || !sim() || practiceLocked()) return;
        const s = String(data).trim();
        if(s==="id name Stockfish 19 Lite WASM")identified=true;
        if (s === "uciok") {
          if(!identified)return fail();
          w.postMessage("setoption name MultiPV value 10");
          w.postMessage("setoption name Skill Level value 20");
          w.postMessage("isready");
        } else if (s === "readyok") {
          clearTimeout(deadline);
          deadline=setTimeout(fail,20000);
          w.postMessage(positionCommand);
          w.postMessage("go depth 11 movetime 2500");
        }
        const match = s.match(
          /multipv (\d+).*score (cp|mate) (-?\d+).* pv (.+)/,
        );
        if (match && !/lowerbound|upperbound/.test(s)) {
          const [, rank, type, num, pv] = match,
            n = Number(num);
          lines.set(+rank, {
            pv,
            score: type === "mate" ? Math.sign(n) * (100000 - Math.abs(n)) : n,
            display:
              type === "mate"
                ? (n > 0 ? "Mate in " : "Faces mate in ") + Math.abs(n)
                : (n > 0 ? "+" : "") + (n / 100).toFixed(2),
          });
        }
        if (!s.startsWith("bestmove ")) return;
        clearTimeout(deadline);
        const primary = s.split(" ")[1],
          seen = new Set();
        let board;
        try{board=restorePractice(Chess,position)}catch{return fail()}
        for (const entry of [...lines.values()].sort(
          (a, b) =>
            Number(b.pv.startsWith(primary)) - Number(a.pv.startsWith(primary)),
        )) {
          const moves = [];
          for (const u of entry.pv.trim().split(/\s+/).slice(0, 4)) {
            try {
              moves.push(board.move(u));
            } catch {
              break;
            }
            if (board.isGameOver()) break;
          }
          for(let i=moves.length;i>0;i--)board.undo();
          if (!moves.length || seen.has(moves[0].lan)) continue;
          seen.add(moves[0].lan);
          variations.push({ ...entry, moves });
        }
        if (variations[0]?.moves[0].lan !== primary) {
          fail();
          return;
        }
        stopEngine();
        replyFen = fen;
        compare();
      };
      w.postMessage("uci");
    } catch {
      fail();
    }
  }
  el("elo").onchange = () => compare();
  const coach = el("learnPanel"), hint = el("learnIdea");
  // Keep coaching next to the position on a laptop, directly below it on a phone.
  const wide = matchMedia("(min-width: 801px)");
  function arrangePractice() {
    const setup = document.querySelector(".arenaSetup");
    if (wide.matches) {
      el("arenaTools").prepend(coach);
      el("arenaTools").querySelector("h2").after(setup);
    } else {
      el("astatus").before(setup);
      el("apromo").after(coach);
    }
  }
  wide.addEventListener("change", arrangePractice);
  arrangePractice();
  let prompt, coachedFen = "", revealed = false;
  function drawCoach(outcome) {
    coach.hidden = !!comeback || !!outcome || sim() || !!pending.length || practiceLocked();
    const fen = g.fen();
    if (coachedFen !== fen || coach.hidden || !coach.open) {
      coachedFen = fen;
      prompt = null;
      revealed = false;
    }
    if (coach.hidden || !coach.open) return;
    hint.hidden = bot();
    if (bot()) {
      el("learnTip").textContent = "What did your last move leave undefended?";
      return;
    }
    prompt ??= ideaFor(g);
    if (!prompt) return;
    hint.textContent = revealed ? "Hide idea" : "Show idea";
    hint.setAttribute("aria-pressed", String(revealed));
    el("learnTip").textContent = revealed ? prompt.answer : prompt.question;
    if (revealed && !sel) {
      for (const sq of [prompt.move.from, prompt.move.to])
        el("aboard").querySelector('[data-square="' + sq + '"]').classList.add("coachSquare");
    }
  }
  hint.onclick = () => {
    if (!prompt || window.inMatch || bot()) return;
    revealed = !revealed;
    sel = "";
    draw();
  };
  coach.ontoggle = () => {
    if (!coach.open) revealed = false;
    el("aboard").querySelectorAll(".coachSquare").forEach(b => b.classList.remove("coachSquare"));
    drawCoach(window.academyOutcome(g));
  };
  el("bots78").onclick = () => window.playBoss124();
  window.playBoss124 = (choice) => {
    if (window.inMatch) return;
    page("arena");
    if (!g.isGameOver() && played.length) {
      if(!choice||!confirm("Start a new game against "+bosses[choice][0]+"? This replaces the current practice position.")){
        el("amode").focus();return;
      }
    }
    coach.open = false;
    el("apos").value = "start";
    el("amode").value = "boss-"+(choice||"raider");
    reset();
  };
  el("learnPlay").onclick = () => {
    if (window.inMatch) return;
    coach.open = true;
    // Keep a game in progress, including custom study positions.
    if (g.isGameOver() || (!played.length && el("amode").value === "free" && el("apos").value === "start")) {
      el("apos").value = "start";
      el("amode").value = "basic";
      reset();
    }
  };
  let announced = false;
  let matchPaused=false;
  const practiceLocked=()=>matchPaused||!!window.inMatch;
  const syncEntry=mountPracticeEntry({
    form:el('entryForm167'),field:el('entryField167'),button:el('entrySubmit167'),status:el('entryStatus167'),
    state:()=>({game:g,ply:played.length,last:played.at(-1),bot:bot(),over:announced,choosing:!!pending.length,live:practiceLocked()}),
    commit:move=>{pre.clear();play(move)}
  });
  for(const event of ['visit','identityChanged','pageshow'])window.addEventListener(event,()=>syncEntry(true));

  const portrait=document.createElement("div");
  portrait.id="opponent124";
  el("astatus").before(portrait);
  function draw(outcome=window.academyOutcome(g)) {
    if(!adaptive()||!played.length||outcome||pace?.hidden)
      describePace(outcome?"Practice complete.":"Adaptive Stockfish · Stronger when you’re ahead, gentler when you’re behind.");
    const role=boss();
    portrait.hidden=!role;
    if(role&&portrait.dataset.bot124!==role){
      portrait.dataset.bot124=role;
      const label=document.createElement("strong");
      label.textContent=bosses[role][0];
      portrait.replaceChildren(label,document.createTextNode(bosses[role][1]));
    }
    el("simulation").hidden = !sim();
    el("startSim").hidden = sim();
    el("strength").parentElement.hidden = el("amode").value !== "engine";
    el("analyze").hidden =
      el("engineinfo").hidden =
      el("enginebar").hidden =
        sim();
    const last = played.at(-1);
    const root=el("aboard");
    // Keep each physical tile and each unchanged piece mounted across a reply.
    // Replacing all 64 elements used to detach a piece during a drag.
    if (root.dataset.orientation !== String(flip) || root.children.length !== 64) {
      root.replaceChildren();
      root.dataset.orientation = String(flip);
    }
    root.querySelector(".mateCrown")?.remove();
    const ownSide = el("amode").value === "free" ? g.turn() : el("aside").value;
    for (let i = 0; i < 64; i++) {
      const j = flip ? 63 - i : i,
        s = "abcdefgh"[j % 8] + (8 - Math.floor(j / 8)),
        p = g.get(s), signature=p ? p.color+p.type : "-";
      let b = root.children[i];
      if(!b){
        b = document.createElement("button");
        b.type = "button";
        b.className = "sq " + ((Math.floor(j / 8) + (j % 8)) % 2 ? "dark" : "light");
        b.dataset.square = s;
        b.onclick = (e) => {
          if (!window.PointerEvent || (!e.pointerType && !e.detail &&
              !e.sourceCapabilities?.firesTouchEvents)) tap(s);
        };
        root.append(b);
      }
      if(b.dataset.pieceSignature !== signature){
        b.dataset.pieceSignature=signature;
        b.classList.toggle("white",p?.color==="w");
        b.classList.toggle("black",p?.color!=="w");
        b.setAttribute("aria-label",squareLabel(s,p));
        // Keep the edge label and its coordinate metadata on subsequent moves.
        const c=b.querySelector(".coord") || document.createElement("span");
        c.className="coord";
        c.textContent=s;
        b.textContent = p ? glyph[p.color === "w" ? p.type.toUpperCase() : p.type] : "";
        b.append(c);
      }
      b.toggleAttribute("data-own",p?.color===ownSide);
      b.classList.remove("coachSquare");
      b.classList.toggle("last",!!last && (last.from===s || last.to===s));
    }
    highlightSelection();
    window.academyMark(root,last,window.academyBrilliance(played));
    pre.waiting(bot() && !outcome);
    const user = el("aside").value;
    window.material85?.("practice",played,flip?"b":"w",g);
    if (outcome) {
      const challenge=comeback;
      let feedback="";
      if(challenge&&!announced&&last){
        const saved=outcome.result==="1/2-1/2"||outcome.result===(user==="w"?"1-0":"0-1");
        window.saveRecovery85(challenge,saved);
        feedback=saved?"Position recovered · Comeback Challenge":"Comeback Challenge · Try a different defense";
        clearChallenge();
      }
      g.setHeader("Result", outcome.result);
      if (!announced && last && !window.inMatch) {
        // Free boards can be populated directly from a finished PGN.
        if (el("amode").value !== "free") window.dispatchEvent(new Event("botFinished125"));
        const opponent = boss() ? bosses[boss()][0] : el("amode").selectedOptions[0].textContent;
        window.dispatchEvent(new CustomEvent("practiceFinished", { detail: {
          fen: g.fen(), pgn: g.pgn(), side: user, stamp: Date.now(), result: outcome.result,
          name: el("amode").value === "free" ? "Practice" : "vs " + opponent,
        }}));
      }
      const newResult = !announced && last && !window.inMatch && !el("mateResult");
      window.academyResult({
        position: g, board: el("aboard"), ...outcome,
        side: el("amode").value === "free" ? null : user,
        extra:feedback,announce: !announced, replay: challenge?()=>window.arena85(challenge.fen,challenge.side,challenge):reset,
        alternate: ["New game", () => {
          el("apos").value = "start";
          el("amode").value = "free";
          reset();
          el("amode").focus();
        }],
        review: last ? () => window.academyReview(g.pgn(), user) : null,
      });
      const dialog=el("mateResult");
      if (newResult && dialog?.open && el("amode").value!=="free" && dialog.dataset.outcome==="win" && !dialog.querySelector("[data-win123]")) {
        const opponent = boss() ? bosses[boss()][0] : el("amode").selectedOptions[0].textContent;
        const button=document.createElement("button"), status=document.createElement("small");
        status.setAttribute("role","status");
        button.type="button";
        button.textContent="Share result";
        button.className="resultLink";
        button.onclick=async()=>{
          try {
            const {shareCard}=await import("./training.js?v=123");
            if (dialog.open) await shareCard("Victory",outcome.reason+" · vs "+opponent,new URL("./?go=arena",location.href).href,status);
          } catch { status.textContent="Could not open sharing."; }
        };
        dialog.append(button,status);
      }
    }
    announced = !!outcome;
    syncEntry();
    el("astatus").textContent = outcome
      ? outcome.reason === "Checkmate"
        ? (g.turn() === "w" ? "Black" : "White") + " wins by checkmate"
        : "Draw · " + outcome.reason
      : (g.turn() === "w" ? "White" : "Black") +
        " to move" + (g.isCheck() ? " · Check" : "") +
        (bot() ? " · Computer" : "");
    drawCoach(outcome);
    el("analyze").disabled = practiceLocked() || !!comeback || !!outcome || bot();
    el("startSim").disabled = practiceLocked() || !!comeback || !!outcome;
    el("arenaMoves").hidden = !last;
    el("aundo").disabled = !!comeback || !last;
    el("ahistory").textContent = played
      .map((m, i) => (i % 2 === 0 ? Math.floor(i / 2) + 1 + ". " : "") + m.san + (window.academyBrilliance(played,i)?"!!":""))
      .join(" ");
    cancelAnimationFrame(scrollFrame);
    scrollFrame=requestAnimationFrame(()=>{
      const list=el("ahistory");
      list.scrollTop=list.scrollHeight;
    });
    el("apromo").replaceChildren();
    for (let m of pending) {
      let b = document.createElement("button");
      b.textContent = { q: "Queen", r: "Rook", b: "Bishop", n: "Knight" }[
        m.promotion
      ];
      b.onclick = () => play(m);
      el("apromo").append(b);
    }
    window.ghostDraw99?.(g);
  }
  function play(m) {
    if(practiceLocked())return;
    cancelSearch();
    const wasBot=bot();
    const confirmed=g.move(m);
    played.push(confirmed);
    window.motion85?.("aboard",confirmed);
    const reply=wasBot && pre.take(g,el("aside").value,played.length,confirmed);
    const outcome=window.academyOutcome(g);
    if(outcome)window.academySound?.finish?.(outcome,el("amode").value==="free"?null:el("aside").value);
    else window.academySound?.play(confirmed.san.startsWith("O-O") ? "castle" : g.isCheck() ? "check" : confirmed.captured ? "capture" : "move");
    if(boss() && bossEligible && outcome?.reason==="Checkmate" && g.turn()!==el("aside").value) {window.reward?.("boss-"+boss());bossEligible=false;}
    sel = "";
    pending = [];
    if(reply){play(reply);return true;}
    draw(outcome);
    schedule();
    if(outcome){
      dropIdle();
      el("engineinfo").textContent="Game finished.";
    }else if(!comeback && !bot() && el("amode").value==="engine"){
      engineSearch(g.fen(),false);
    }
  }
  window.practiceFen = (fen,options={}) => {
    if(window.inMatch)return false;
    let position;
    try { position=legalPosition(fen); } catch { return false; }
    // Keep the existing study-position path, but ask before replacing an
    // unfinished practice game when opening evidence launches adaptive play.
    const spar=options.adaptive===true;
    if(spar){
      if(document.hidden||position.turn()!==options.side||position.isGameOver())return false;
      if(!g.isGameOver()&&played.length&&!confirm("Replace the current practice position?"))return false;
      if(window.inMatch||document.hidden)return false;
    }
    clearChallenge();
    pre.clear();
    bossEligible=false;
    stopEngine();
    clearTimeout(timer);
    g = position;
    played=[];
    sel = "";
    pending = [];
    flip = g.turn() === "b";
    let opt = el("apos").querySelector("[data-study]");
    if (!opt) {
      opt = new Option("Study position", fen);
      opt.dataset.study = "1";
      el("apos").add(opt);
    }
    opt.textContent = spar ? "Opening reply practice" : "Study position";
    opt.value = position.fen();
    el("apos").value = position.fen();
    el("aside").value = g.turn();
    el("amode").value = spar ? "adaptive" : "engine";
    page("arena");
    draw();
    el("engineinfo").textContent = spar ? "Unrated opening practice against Adaptive Stockfish." : "Play this position against Stockfish.";
    return true;
  };
  // A drag started while Stockfish was thinking may span its reply. Only the
  // same player, piece and game may complete it. Tap rechecks legality below.
  const ply = () => 2*g.moveNumber() + Number(g.turn()==="b");
  liveInput(el("aboard"), {
    press(square) {
      if (pending.length || announced || window.inMatch) return null;
      const tile = el("aboard").querySelector('[data-square="' + square + '"]');
      const own=tile.hasAttribute("data-own"), waiting=bot();
      if(own && !waiting){
        sel=square;
        highlightSelection();
      }
      return { square, tile, own, position:g, signature:tile.dataset.pieceSignature,
        waiting, ply:ply(), mode:el("amode").value };
    },
    release(start, end) {
      if (!start.tile.isConnected || window.inMatch || start.position!==g ||
          start.mode!==el("amode").value || pending.length || announced ||
          start.signature!==start.tile.dataset.pieceSignature) return;
      const delta=ply()-start.ply;
      if(delta!==0 && !(delta===1 && start.waiting && start.own && !bot()))return;
      if (start.own) {
        if (start.square===end && !start.waiting)return;
        if (start.square!==end) {
          if (g.get(end)?.color===g.get(start.square)?.color) {
            sel="";
            highlightSelection();
            return;
          }
          if (bot()) {
            pre.clear();
            tap(start.square);
          } else sel = start.square;
        }
      }
      tap(end);
    },
    cancel() {
      if (sel && !pending.length) {
        sel = "";
        highlightSelection();
      }
    },
  });
  // The position is unchanged while selecting. Keep mounted pieces and
  // pointer targets, and only update selection and legal destination marks.
  function highlightSelection(){
    choices=sel?g.moves({square:sel,verbose:true}):[];
    const targets=new Set(choices.map(m=>m.to));
    for(const b of el("aboard").children){
      const s=b.dataset.square;
      b.classList.toggle("selected",s===sel);
      b.classList.toggle("legal",targets.has(s));
      b.style.boxShadow=sim()&&!sel&&suggestion&&
          (s===suggestion.from||s===suggestion.to)?"inset 0 0 0 4px #18a99e":"";
    }
  }
  function tap(s) {
    if (window.inMatch || announced || pending.length) return;
    if(bot())return pre.tap(g,el("aside").value,s,played.length+1);
    if (g.get(s)?.color === g.turn()) {
      sel = s;
      highlightSelection();
      return;
    }
    if (!sel) return;
    // A pickup can straddle a bot reply. Only reuse the selected moves
    // when their source and position still match this turn.
    if(choices[0]?.from!==sel || choices[0].before!==g.fen())
      choices=g.moves({square:sel,verbose:true});
    const m=choices.filter(x=>x.to===s);
    if (m.length > 1) {
      pending = m;
      draw();
    } else if (m.length) play(m[0]);
    else {
      sel = "";
      highlightSelection();
    }
  }
  function tacticalReply(delay){
    const fen=g.fen(),style=boss(),token=request,started=performance.now();
    let snapshot;
    try{snapshot=practiceSnapshot(fen,played)}catch{
      el("engineinfo").textContent="Practice history could not be verified. Undo or restart.";
      return;
    }
    let finished=false;
    const current=()=>token===request && !finished && !window.inMatch && bot() && g.fen()===fen;
    function finish(lan){
      if(!current())return;
      finished=true;
      clearTimeout(deadline);
      worker?.terminate();
      worker=null;
      timer=setTimeout(()=>{
        if(token!==request || window.inMatch || !bot() || g.fen()!==fen || !lan)return;
        const reply=g.moves({square:lan.slice(0,2),verbose:true}).find(m=>m.lan===lan);
        if(reply)play(reply);
      },Math.max(0,delay-(performance.now()-started)));
    }
    function fallback(){
      if(current())finish(choosePracticeMove(fen,style,Math.random,snapshot));
    }
    try{
      worker=new Worker(new URL("./practice-bot139.js?v=177",import.meta.url),{type:"module"});
      worker.onmessage=({data})=>finish(data);
      worker.onerror=worker.onmessageerror=fallback;
      deadline=setTimeout(fallback,2500);
      worker.postMessage({fen,style,snapshot});
    }catch{fallback();}
  }
  function schedule() {
    clearComparison();
    clearTimeout(timer);
    if(announced)el("simStatus").textContent=el("astatus").textContent;
    if(!bot() || announced || practiceLocked())return;
    if(sim())return simulate();
    if(adaptive()||el("amode").value==="engine")return engineSearch(g.fen(),true);
    // Start calculating now, overlapping the selected piece animation.
    const delay=Number(el("motion85").value)||0;
    if(el("amode").value==="basic" || boss())return tacticalReply(delay);
    const token=request;
    timer=setTimeout(()=>{
      if(token!==request || window.inMatch || !bot() || announced)return;
      const ms=g.moves({verbose:true});
      if(!ms.length)return;
      if(el("amode").value==="ghost99"){
        const choice=window.ghostChoice99?.(g);
        const reply=ms.find(move=>move.lan===choice);
        if(reply)return play(reply);
        el("astatus").textContent="Ghost unavailable. Choose another practice mode.";
        return;
      }
      play(ms[Math.floor(Math.random()*ms.length)]);
    },delay);
  }
  function reset() {
    clearChallenge();
    revealed = false;
    pre.clear();
    stopEngine();
    clearTimeout(timer);
    g =
      el("apos").value === "start" ? new Chess() : new Chess(el("apos").value);
    played=[];
    sel = "";
    pending = [];
    flip = el("aside").value === "b";
    bossEligible=!!boss() && el("apos").value==="start";
    draw();
    schedule();
  }
  el("startSim").onclick = () => {
    el("amode").value = "sim";
    el("amode").onchange();
  };
  el("amode").onchange = () => {
    pre.clear();
    if (!sim()) return reset();
    stopEngine();
    clearTimeout(timer);
    sel = "";
    pending = [];
    draw();
    schedule();
  };
  for (let id of ["apos", "aside"]) el(id).onchange = reset;
  el("areset").onclick = ()=>{
    if(comeback){
      if(!confirm("End this attempt and return to practice?"))return;
      if(played.length)window.saveRecovery85(comeback,false);
      el("apos").value="start";
    }
    reset();
  };
  el("aflip").onclick = () => {
    flip = !flip;
    draw();
  };
  el("aundo").onclick = () => {
    pre.clear();
    bossEligible=false;
    stopEngine();
    clearTimeout(timer);
    if(adaptive())describePace("Move undone. Difficulty updates after your move.");
    if(g.undo())played.pop();
    g.setHeader("Result", "*");
    if(bot() && played.length && g.undo())played.pop();
    sel = "";
    pending = [];
    draw();
    schedule();
  };
  el("analyze").onclick = () => {
    if(practiceLocked())return;
    if (bot() || g.isGameOver()) {
      el("engineinfo").textContent = "Analyze a position on your turn before the game ends.";
      return;
    }
    engineSearch(g.fen(), false);
  };
  el("pgnout").onclick = () => (el("pgnbox").value = g.pgn());
  el("pgnin").onclick = () => {
    pre.clear();
    try {
      let n = new Chess();
      n.loadPgn(el("pgnbox").value);
      stopEngine();
      clearTimeout(timer);
      played = n.history({verbose:true});
      g = n;
      announced = false;
      el("amode").value = "free";
      sel = "";
      pending = [];
      draw();
    } catch (e) {
      el("engineinfo").textContent = "Invalid PGN: " + e.message;
    }
  };
  reset();
  // The live-start event is delivered just before the global flag changes.
  // Hide stale practice advice immediately, including on a match restored
  // before this module loaded. Only resume on a later visit to Practice.
  function lockPractice(){
    if(matchPaused)return;
    matchPaused=true;
    describePace("");
    const pendingComparison=sim()&&bot()&&variations.length>0;
    pauseTurn();
    if(pendingComparison)pausedTurn=request;
    pre.clear();sel='';clearComparison();highlightSelection();
    prompt=null;revealed=false;coachedFen='';
    for(const tile of el('aboard').querySelectorAll('.coachSquare'))tile.classList.remove('coachSquare');
    el('learnTip').textContent='';hint.setAttribute('aria-pressed','false');
    coach.hidden=true;el('analyze').disabled=true;el('startSim').disabled=true;
    el('arena').inert=true;
    syncEntry(true);
  }
  function unlockPractice(){
    if(window.inMatch)return;
    if(matchPaused){
      matchPaused=false;el('arena').inert=false;
      if(!announced)draw();
      syncEntry(true);
    }
    resumeTurn();
  }
  window.addEventListener('liveStart',lockPractice);
  window.addEventListener('visit',({detail})=>{
    if(detail==='arena')unlockPractice();
    else dropIdle();
  });
  window.addEventListener('pageshow',()=>{
    if(window.inMatch)lockPractice();
    else if(!el('arena').classList.contains('hidden'))unlockPractice();
    else if(!matchPaused)resumeTurn();
  });
  if(window.inMatch)lockPractice();

  let ct,
    ctline = [],
    ctgame,
    cti = 0,
    ctsel = "",
    ctwrong = 0,
    cthints = 0,
    ctdone = false,
    cttimer,
    ctall = [],
    ctrecords = {};
  try {
    ctrecords = JSON.parse(localStorage.getItem("gm-catalog-progress") || "{}");
  } catch {}
  const ctkey = (x) => x.eco + "|" + x.name + "|" + x.pgn;
  function ctNote(m) {
    if (m.san.includes("O-O"))
      return "Castle to improve king safety and connect the rooks.";
    if (m.captured)
      return (
        "Capture " +
        m.captured.toUpperCase() +
        "; consider the resulting material and pawn structure."
      );
    if (m.piece === "n" || m.piece === "b")
      return "Consider development, active squares and central control.";
    if (m.piece === "p")
      return "Consider the pawn structure, space and squares controlled.";
    return "Consider piece activity, threats and king safety.";
  }
  window.catalogTrain = (x, all) => {
    try {
      let c = new Chess();
      c.loadPgn(x.pgn);
      ctline = c.history({ verbose: true });
      if (!ctline.length) throw Error("Empty line");
      if (ctline.length === 1 && el("ctside").value === "b")
        el("ctside").value = "w";
      el("ctside").options[1].disabled = ctline.length === 1;
      ct = x;
      el("ctside").disabled = !!x.side;
      if (x.side) el("ctside").value = x.side;
      ctall = all;
      ctReset();
      page("catalogtrain");
      window.scrollTo(0, 0);
    } catch (e) {
      el("catstatus").textContent = "Cannot train this line: " + e.message;
    }
  };
  function ctReset() {
    clearTimeout(cttimer);
    ctgame = new Chess();
    cti = 0;
    ctsel = "";
    ctwrong = 0;
    cthints = 0;
    ctdone = false;
    ctDraw();
    ctAuto();
  }
  function ctAuto() {
    clearTimeout(cttimer);
    if (
      !ctdone &&
      el("ctmode").value !== "learn" &&
      ctgame.turn() !== el("ctside").value
    )
      cttimer = setTimeout(ctAdvance, 300);
  }
  function ctAdvance() {
    if (ctdone) return;
    let m = ctline[cti];
    ctgame.move({ from: m.from, to: m.to, promotion: m.promotion });
    window.academySound?.play(m.captured ? "capture" : "move");
    cti++;
    ctsel = "";
    if (cti === ctline.length) {
      ctdone = true;
      if (el("ctmode").value !== "learn") window.dispatchEvent(new Event("openingFinished125"));
      if (el("ctmode").value === "exam") {
        let k = ctkey(ct),
          r = ctrecords[k] || { level: 0 };
        let level = ctwrong || cthints ? 0 : Math.min(7, r.level + 1);
        if (level) window.reward?.("line-" + ct.pgn);
        ctrecords[k] = {
          level,
          due: Date.now() + [0, 1, 3, 7, 14, 30, 60, 90][level] * 86400000,
        };
        try {
          localStorage.setItem(
            "gm-catalog-progress",
            JSON.stringify(ctrecords),
          );
        } catch {}
      }
    }
    ctDraw();
    ctAuto();
  }
  function ctDraw() {
    let m = ctline[cti],
      mode = el("ctmode").value,
      side = el("ctside").value,
      rec = ctrecords[ctkey(ct)];
    el("ctname").textContent = ct.eco + " · " + ct.name;
    el("ctmaster").textContent =
      "Recall mastery: " + Math.round(((rec?.level || 0) / 7) * 100) + "%";
    el("ctturn").textContent = ctdone
      ? "Line complete"
      : ctgame.turn() === "w"
        ? "White to move"
        : "Black to move";
    el("ctfeedback").textContent = ctdone
      ? "Line complete. " +
        (mode === "exam"
          ? ctwrong || cthints
            ? "Repeat for clean recall."
            : "Clean exam recorded."
          : "Try a recall exam next.")
      : mode === "exam"
        ? cthints
          ? "Hint: " + m.san
          : "Recall the next move."
        : m.san + " · " + ctNote(m);
    el("ctmoves").textContent = ctgame
      .history()
      .map((v, i) => (i % 2 === 0 ? Math.floor(i / 2) + 1 + ". " : "") + v)
      .join(" ");
    el("cterrors").textContent = ctwrong + " mistakes · " + cthints + " hints";
    el("ctnext").disabled = ctdone || mode !== "learn";
    el("cthint").disabled = ctdone || mode === "exam";
    const last = ctgame.history({ verbose: true }).at(-1),
      targets = ctsel
        ? ctgame.moves({ square: ctsel, verbose: true }).map((x) => x.to)
        : [];
    el("ctboard").replaceChildren();
    for (let i = 0; i < 64; i++) {
      let j = side === "b" ? 63 - i : i,
        s = "abcdefgh"[j % 8] + (8 - Math.floor(j / 8)),
        p = ctgame.get(s),
        b = document.createElement("button");
      b.className =
        "sq " +
        ((Math.floor(j / 8) + (j % 8)) % 2 ? "dark" : "light") +
        " " +
        (p?.color === "w" ? "white" : "black") +
        (s === ctsel ? " selected" : "");
      b.textContent = p
        ? glyph[p.color === "w" ? p.type.toUpperCase() : p.type]
        : "";
      b.setAttribute("aria-label", squareLabel(s, p));
      if (targets.includes(s)) b.classList.add("legal");
      if (last && [last.from, last.to].includes(s)) b.classList.add("last");
      if (m && mode !== "exam" && [m.from, m.to].includes(s))
        b.style.boxShadow = "inset 0 0 0 3px #409c65";
      let c = document.createElement("span");
      c.className = "coord";
      c.textContent = s;
      b.append(c);
      b.onclick = () => {
        if (ctdone || (mode !== "learn" && ctgame.turn() !== side)) return;
        if (ctgame.get(s)?.color === ctgame.turn()) {
          ctsel = s;
          ctDraw();
          return;
        }
        if (!ctsel) return;
        if (ctsel === m.from && s === m.to) {
          if (
            m.promotion &&
            !confirm(
              "Promote to " + m.promotion.toUpperCase() + " as in this line?",
            )
          )
            return;
          ctAdvance();
        } else {
          ctwrong++;
          ctsel = "";
          ctDraw();
          el("ctfeedback").textContent =
            "Not the move in this line. Try again.";
        }
      };
      el("ctboard").append(b);
    }
  }
  el("ctnext").onclick = ctAdvance;
  el("ctreset").onclick = ctReset;
  el("ctmode").onchange = ctReset;
  el("ctside").onchange = ctReset;
  el("cthint").onclick = () => {
    cthints++;
    ctDraw();
  };
  el("ctvariation").onclick = () => {
    let family = ct.name.split(":")[0],
      a = ctall.filter(
        (x) => x.name.split(":")[0] === family && ctkey(x) !== ctkey(ct),
      );
    if (a.length)
      window.catalogTrain(a[Math.floor(Math.random() * a.length)], ctall);
    else el("ctfeedback").textContent = "No related variations found.";
  };
  el("ctreview").onclick = () => {
    let a = ctall.filter((x) => ctrecords[ctkey(x)]?.due <= Date.now());
    if (a.length) {
      el("ctmode").value = "exam";
      window.catalogTrain(a[0], ctall);
    } else el("ctfeedback").textContent = "No recorded catalog reviews due.";
  };

  const puzzles = [
    {
      n: "Back rank mate",
      fen: "6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1",
      task: "White to move: deliver checkmate in one.",
      mate: true,
    },
    {
      n: "Queen and king",
      fen: "7k/5K2/8/6Q1/8/8/8/8 w - - 0 1",
      task: "White to move: deliver checkmate in one.",
      mate: true,
    },
    {
      n: "Knight fork",
      fen: "4k3/8/8/3N4/8/8/8/4K1q1 w - - 0 1",
      task: "White to move: fork the king and queen with your knight.",
      target: "d5f6",
    },
    {
      n: "Capture the queen",
      fen: "4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1",
      task: "White to move: win the undefended queen.",
      target: "e4d5",
    },
    {
      n: "Black back rank",
      fen: "4r1k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1",
      task: "Black to move: deliver checkmate in one.",
      mate: true,
    },
    {
      n: "Rook skewer",
      fen: "8/8/8/8/8/4q3/4k3/R6K w - - 0 1",
      task: "White to move: check along the e-file, skewering the queen.",
      target: "a1e1",
    },
  ];
  // Correct fork geometry: queen on h5, knight f6 attacks h5 and e8.
  puzzles[2].fen = "4k3/8/8/3N3q/8/8/8/4K3 w - - 0 1";
  puzzles[5].fen = "8/8/8/4q3/4k3/8/8/R5K1 w - - 0 1";
  let ti = 0,
    tg,
    ts = "",
    wrong = 0,
    done = false,
    records = {};
  try {
    records = JSON.parse(localStorage.getItem("gm-tactics-v3") || "{}");
    if (!records || typeof records !== "object") records = {};
  } catch {}
  const starterMastered = () => puzzles.filter((_, i) => records[i]?.clean).length;
  const solvedStarter = i => typeof records[i]?.clean === "boolean";
  const starterCount = () => puzzles.filter((_, i) => solvedStarter(i)).length;
  let replaying = false, starterTurn = 0;
  starterHistory99(() => !done ? puzzles[ti].fen : "");
  function logStarter(result, move) {
    const p = puzzles[ti];
    const lan = result === "solved" ? move.lan : p.target ||
      new Chess(p.fen).moves({verbose:true}).find(m => m.san.endsWith("#"))?.lan;
    recordPuzzle99({fen:p.fen, moves:[lan], title:p.n, mode:"Starter"},result,move?.san);
  }
  window.addEventListener("visit", ({detail}) => { if (detail !== "tactics") starterTurn++; });
  ti = Math.max(0, puzzles.findIndex((_, i) => !solvedStarter(i)));
  function tdraw() {
    let pz = puzzles[ti];
    el("ttitle").textContent = done ? pz.n : "Puzzle " + (ti + 1);
    el("ttask").textContent = done ? pz.task : "Find the best move.";
    el("tturn").textContent = done
      ? "Solved"
      : tg.turn() === "w"
        ? "White to move"
        : "Black to move";
    const clean = starterMastered();
    const solved = starterCount();
    const complete = solved === puzzles.length && !replaying;
    el("tnext").textContent = complete ? "Continue to Puzzle Lab" : "Next puzzle";
    el("replay97").hidden = !complete;
    el("starterNote97").textContent = complete
      ? "Starter set complete. Continue with adaptive puzzles or replay these six."
      : replaying ? "Starter set · Replay" : "Solve on your first try to earn mastery.";
    el("tstats").textContent =
      solved + "/" + puzzles.length + " solved · " +
      clean + "/" + puzzles.length + " clean solves · " +
      wrong +
      " mistakes this attempt";
    el("tboard").replaceChildren();
    for (let i = 0; i < 64; i++) {
      let j = pz.fen.split(" ")[1] === "b" ? 63 - i : i,
        s = "abcdefgh"[j % 8] + (8 - Math.floor(j / 8)),
        p = tg.get(s),
        b = document.createElement("button");
      b.className =
        "sq " +
        ((Math.floor(j / 8) + (j % 8)) % 2 ? "dark" : "light") +
        " " +
        (p?.color === "w" ? "white" : "black");
      b.textContent = p
        ? glyph[p.color === "w" ? p.type.toUpperCase() : p.type]
        : "";
      let c = document.createElement("span");
      c.className = "coord";
      c.textContent = s;
      b.append(c);
      b.dataset.square = s;
      b.setAttribute("aria-label", squareLabel(s, p));
      b.onclick = () => ttap(s);
      el("tboard").append(b);
    }
  }
  function ttap(s) {
    if (done) return;
    if (tg.get(s)?.color === tg.turn()) {
      if (ts === s) return;
      ts = s;
      const targets = new Set(tg.moves({square: ts, verbose: true}).map(m => m.to));
      for (const tile of el("tboard").children) {
        tile.classList.toggle("selected", tile.dataset.square === ts);
        tile.style.boxShadow = targets.has(tile.dataset.square) ? "inset 0 0 0 3px #409c65" : "";
      }
      return;
    }
    let m =
      ts && tg.moves({ square: ts, verbose: true }).find((x) => x.to === s);
    if (!m) return;
    let pz = puzzles[ti];
    tg.move(m);
    let ok = pz.mate ? tg.isCheckmate() : m.from + m.to === pz.target;
    window.academySound?.play(ok ? "correct" : "incorrect");
    if (ok) {
      done = true;
      if (!wrong) window.reward?.("basic-" + ti);
      records[ti] = { clean: (!wrong) || !!records[ti]?.clean };
      if (replaying && ti === puzzles.length - 1) replaying = false;
      try {
        localStorage.setItem("gm-tactics-v3", JSON.stringify(records));
      } catch {}
      el("tfeedback").textContent = "Solved · " + m.san;
      logStarter("solved", m);
      window.previousPuzzle97?.({fen:pz.fen,moves:tg.history({verbose:true}).map(move=>move.lan),title:pz.n});
      const turn = starterTurn;
      queueMicrotask(() => {
        if (turn === starterTurn && !window.inMatch && done) nextStarter();
      });
    } else {
      logStarter("miss", m);
      tg.undo();
      wrong++;
      el("tfeedback").textContent =
        "Legal move, but not the solution. Try again.";
    }
    ts = "";
    tdraw();
  }
  function tstart() {
    starterTurn++;
    tg = new Chess(puzzles[ti].fen);
    ts = "";
    wrong = 0;
    done = false;
    el("tfeedback").textContent = "";
    tdraw();
  }
  el("tretry").onclick = tstart;
  el("replay97").onclick = () => {
    replaying = true;
    ti = 0;
    tstart();
  };
  function nextStarter() {
    if (starterCount() === puzzles.length && (!replaying || ti === puzzles.length - 1)) {
      starterTurn++;
      replaying = false;
      tdraw();
      return window.openPuzzleLab97 ? window.openPuzzleLab97() : page("lab");
    }
    ti = (ti + 1) % puzzles.length;
    if (!replaying) {
      while (solvedStarter(ti)) ti = (ti + 1) % puzzles.length;
    }
    tstart();
  }
  el("tnext").onclick = () => {
    if (!done) logStarter("skip");
    nextStarter();
  };
  tstart();
} catch (e) {
  el("astatus").textContent =
    "Chess rules could not load. Check internet and refresh.";
}

