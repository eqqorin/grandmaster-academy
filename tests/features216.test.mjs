import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { checked } from "../position216.js";
import { createAnalysisWorker } from "../engine216.js";
import { DEFAULT_POSITION } from "../assets/chess.mjs";

const root = new URL("../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
const html = read("index.html");

test("optional modules stay outside preload, static imports and PWA install", () => {
  const seen = new Set();
  function visit(url) {
    if (seen.has(url.href)) return;
    seen.add(url.href);
    const source = readFileSync(url, "utf8");
    for (const match of source.matchAll(/^\s*import\s+(?:[^"'();]*?\s+from\s*)?["'](\.\.?\/[^"']+)["']/gm))
      visit(new URL(match[1], url));
  }
  for (const [,src] of html.matchAll(/(?:src|href)="([^"]+\.m?js(?:\?[^"]*)?)"/g))
    visit(new URL(src,root));
  const worker = read("sw.js");
  const {files,shell} = runInNewContext(
    worker.slice(worker.indexOf("const files ="), worker.indexOf("const absolute ="))+"\n({files,shell})"
  );
  for (const path of ["boards.js","review.js","review-layout216.js","engine216.js",
    "fair-admin216.js","admin116.js","discord-admin.js","beta115.js","pgn123.js"]) {
    assert.ok(files.some(file=>file.split("?")[0]===path),path+" missing from cache manifest");
    assert.ok(!shell.has(path),path+" in install shell");
    assert.ok(![...seen].some(url=>new URL(url).pathname.endsWith("/"+path)),path+" at boot");
  }
  for (const file of ["account.js","online.js","training.js"]) {
    assert.equal([...seen].filter(url=>new URL(url).pathname.endsWith("/"+file)).length,1,file);
  }
  assert.doesNotMatch(html,/id="(?:workbench66|reviewBoard|fair126|admin115|club117|push118|growth115|socials138)"/);
});

test("editor and review validate the same FEN constraints", () => {
  assert.equal(checked(DEFAULT_POSITION),DEFAULT_POSITION);
  assert.throws(()=>checked("not a FEN"),/six-field/);
  assert.throws(()=>checked("4k3/8/8/8/8/8/8/4K3 w K - 0 1"),/castling/);
});

test("analysis workers are independent and cannot start during a live game", t => {
  const old = globalThis.Worker, match = globalThis.inMatch;
  t.after(()=>{globalThis.Worker=old;globalThis.inMatch=match;});
  globalThis.Worker=class { constructor(url){ this.path=url.pathname; } };
  assert.match(createAnalysisWorker().path,/stockfish-19-lite-single\.js$/);
  assert.match(createAnalysisWorker(true).path,/stockfish-19-single\.js$/);
  assert.notEqual(createAnalysisWorker(),createAnalysisWorker());
  globalThis.inMatch=true;
  assert.throws(()=>createAnalysisWorker(),/live play/);
});
