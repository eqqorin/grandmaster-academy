function scoreLine(line) {
  const m = line.match(/\bscore (mate|cp) (-?\d+)\b/);
  if (!m || /upperbound|lowerbound/.test(line)) return null;
  const n = Number(m[2]);
  return m[1] === "cp" ? n : (n > 0 ? 1 : -1) * (1e5 - Math.min(9999, Math.abs(n)));
}

// ../gm/src/lib/engine.ts
var Engine = class {
  worker;
  cancel;
  close() {
    this.cancel?.();
    this.worker?.terminate();
    this.worker = void 0;
  }
  wait(command, accept) {
    const worker = this.worker;
    return new Promise((resolve, reject) => {
      const done = (bad = false) => {
        clearTimeout(timer);
        worker.onmessage = worker.onerror = null;
        this.cancel = void 0;
        if (bad) reject(Error("Stockfish unavailable"));
        else resolve();
      };
      const timer = setTimeout(() => done(true), 2e4);
      this.cancel = () => done(true);
      worker.onerror = () => done(true);
      worker.onmessage = (e) => {
        for (const line of String(e.data).split("\n"))
          if (accept(line.trim())) {
            done();
            break;
          }
      };
      worker.postMessage(command);
    });
  }
  async start() {
    const threaded = false;
    for (const multi of threaded ? [true, false] : [false]) {
      try {
        this.worker = new Worker(
          "/assets/sf19/stockfish-19-lite" + (multi ? "" : "-single") + ".js"
        );
        await this.wait("uci", (s) => s === "uciok");
        this.worker.postMessage("setoption name UCI_ShowWDL value true");
        if (multi) this.worker.postMessage("setoption name Threads value 2");
        this.worker.postMessage("setoption name Hash value 16");
        await this.wait("isready", (s) => s === "readyok");
        return;
      } catch (e) {
        if (!this.worker || !multi) throw e;
        this.close();
      }
    }
  }
  async search(fen, moves = []) {
    let wdl;
    let score = null, move = "";
    this.worker.postMessage(
      "position fen " + fen + (moves.length ? " moves " + moves.join(" ") : "")
    );
    await this.wait("go depth 12 movetime 200", (line) => {
      const cp = scoreLine(line);
      if (cp !== null) {
        score = cp;
        wdl = line.match(/\bwdl (\d+) (\d+) (\d+)/)?.slice(1).map(Number);
      }
      if (!line.startsWith("bestmove ")) return false;
      move = line.split(" ")[1];
      return true;
    });
    if (score === null || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move))
      throw Error("Incomplete search");
    const value = score;
    const odds = (flip) => {
      if (wdl) return Math.round((wdl[flip ? 2 : 0] + wdl[1]) / 10);
      const cp = flip ? -value : value;
      return Math.round(100 / (1 + Math.exp(-(cp + 100) / 40)));
    };
    return {
      score: value,
      move,
      survival: odds(false),
      opponentSurvival: odds(true)
    };
  }
};
export {
  Engine
};
/*! Bundled license information:

chess.js/dist/esm/chess.js:
  (**
   * @license
   * Copyright (c) 2025, Jeff Hlywa (jhlywa@gmail.com)
   * All rights reserved.
   *
   * Redistribution and use in source and binary forms, with or without
   * modification, are permitted provided that the following conditions are met:
   *
   * 1. Redistributions of source code must retain the above copyright notice,
   *    this list of conditions and the following disclaimer.
   * 2. Redistributions in binary form must reproduce the above copyright notice,
   *    this list of conditions and the following disclaimer in the documentation
   *    and/or other materials provided with the distribution.
   *
   * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
   * AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
   * IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
   * ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE
   * LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
   * CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
   * SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
   * INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
   * CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
   * ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
   * POSSIBILITY OF SUCH DAMAGE.
   *)
*/
