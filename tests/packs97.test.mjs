// Run with node tests/packs97.test.mjs. Add --replay to replay every move.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { Chess } from "../assets/chess.mjs";
import { catalog97, loadExtra97 } from "../extra97.js";

const folder = new URL("../assets/packs97/",import.meta.url);
const core = JSON.parse(await readFile(new URL("../assets/problems.json",import.meta.url)));
const key = fen => fen.split(" ").slice(0,4).join(" ");
const ids = new Set(core.map(row=>row[0]));
const positions = new Set(core.map(row=>key(row[1])));
const requested = [];
const browserFetch = globalThis.fetch;
const chess = new Chess();
const replay = process.argv.includes("--replay");
let offline = true;
let moves = 0;
let corrupt = null;
let persistent = false;
try {
  globalThis.fetch = async (url,options) => {
    assert.equal(options.mode,"same-origin");
    assert.equal(url.href.startsWith(folder.href),true);
    requested.push(url.href);
    if (corrupt===url.href && (persistent || options.cache!=="reload")) {
      const rows = JSON.parse(await readFile(url));
      // Still valid JSON and valid-shaped moves, but not the published bytes.
      rows[0][1] = rows[1][1];
      return new Response(JSON.stringify(rows)+"\n");
    }
    if(offline) throw Error("Offline");
    return new Response(await readFile(url));
  };
  assert.deepEqual(await loadExtra97("../index"),[]);
  assert.equal(requested.length,0);
  assert.equal((await catalog97()).total,0);
  offline = false;
  const index = await catalog97();
  assert.equal(index.total,102819);
  assert.equal(index.sets.length,104);
  assert.equal(requested.length,2,"Index fetch must not download any packs");
  assert.deepEqual(await loadExtra97("p001-000000000000"),[]);
  assert.equal(requested.length,2);
  offline = true;
  assert.deepEqual(await loadExtra97(index.sets[0].name),[]);
  offline = false;
  for (const {name,count,low,high,motifs} of index.sets) {
    const [rows,again] = await Promise.all([loadExtra97(name),loadExtra97(name)]);
    assert.equal(rows,again,"Concurrent reads should share one file");
    assert.equal(rows.length,count);
    const digest = createHash("sha256").update(JSON.stringify(rows)+"\n").digest("hex");
    assert.equal(digest.slice(0,12),name.slice(-12),name);
    const ratings = rows.map(row=>row[3]);
    assert.equal(Math.min(...ratings),low);
    assert.equal(Math.max(...ratings),high);
    const found = {};
    for(const [id,fen,sequence,,theme] of rows){
      assert.ok(!ids.has(id),id);
      ids.add(id);
      const position = key(fen);
      assert.ok(!positions.has(position),position);
      positions.add(position);
      found[theme] = (found[theme]||0)+1;
      moves += sequence.length;
      if (replay) {
        chess.load(fen);
        for(const uci of sequence){
          assert.equal(chess.move(uci).lan,uci,id);
        }
        if(theme.startsWith("mateIn")) assert.equal(chess.isCheckmate(),true,id);
      }
    }
    assert.deepEqual(found,motifs,name);
  }
  assert.equal(requested.length,index.sets.length+3);
  const first = index.sets[0];
  corrupt = new URL(first.name+".json",folder).href;
  persistent = true;
  const before = requested.length;
  assert.deepEqual(await loadExtra97(first.name),[],"Repeated corrupt bytes must never be accepted");
  assert.equal(requested.length,before+2,"Exactly one integrity retry");
  persistent = false;
  assert.equal((await loadExtra97(first.name)).length,first.count,"A fresh valid response restores the pack");
  assert.equal(requested.length,before+4);
  corrupt = null;
  assert.equal(positions.size,104213);
  console.log("Position checks passed:",positions.size,"unique positions,",index.total,
    "in lazy packs,",moves,"solution moves",replay?"replayed":"indexed");
} finally {
  globalThis.fetch = browserFetch;
}
