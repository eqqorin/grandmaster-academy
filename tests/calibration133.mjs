// Offline, Node 24. First run node supabase/worker129/build.mjs, then
// node tests/calibration133.mjs. There are no account, database or network calls.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {Worker, parentPort, isMainThread} from "node:worker_threads";

// Public move scores only, without commentary. Year-round, White, Black, SAN.
// All nine 1921 and 1927 championship games in the selected PGN Mentor archive:
// https://github.com/Ekrizdis367/obsidian-caissa/blob/main/src/chess/wcc-data.generated.ts
// Source blob 46bf05700bfb873e18b2be6b7386e6db82eb6003. A/B/C are consistent
// across colors. We simulate one 30-day window, not the original match dates.
const fixtures = [
  ["1921-05","A","B",
    "d4 d5 Nf3 Nf6 c4 e6 Bg5 Nbd7 e3 Be7 Nc3 O-O Rc1 b6 cxd5 exd5 Qa4 c5 Qc6 Rb8 Nxd5 Bb7 Nxe7+ " +
    "Qxe7 Qa4 Rbc8 Qa3 Qe6 Bxf6 Qxf6 Ba6 Bxf3 Bxc8 Rxc8 gxf3 Qxf3 Rg1 Re8 Qd3 g6 Kf1 Re4 Qd1 Qh3+ " +
    "Rg2 Nf6 Kg1 cxd4 Rc4 dxe3 Rxe4 Nxe4 Qd8+ Kg7 Qd4+ Nf6 fxe3 Qe6 Rf2 g5 h4 gxh4 Qxh4 Ng4 Qg5+ " +
    "Kf8 Rf5 h5 Qd8+ Kg7 Qg5+ Kf8 Qd8+ Kg7 Qg5+ Kf8 b3 Qd6 Qf4 Qd1+ Qf1 Qd2 Rxh5 Nxe3 Qf3 Qd4 Qa8+ " +
    "Ke7 Qb7+ Kf8 Qb8+"],
  ["1921-10","B","A",
    "d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7 Qc2 c5 Rd1 Qa5 Bd3 h6 Bh4 cxd4 exd4 dxc4 Bxc4 Nb6 " +
    "Bb3 Bd7 O-O Rac8 Ne5 Bb5 Rfe1 Nbd5 Bxd5 Nxd5 Bxe7 Nxe7 Qb3 Bc6 Nxc6 bxc6 Re5 Qb6 Qc2 Rfd8 Ne2 " +
    "Rd5 Rxd5 cxd5 Qd2 Nf5 b3 h5 h3 h4 Qd3 Rc6 Kf1 g6 Qb1 Qb4 Kg1 a5 Qb2 a4 Qd2 Qxd2 Rxd2 axb3 axb3 " +
    "Rb6 Rd3 Ra6 g4 hxg3 fxg3 Ra2 Nc3 Rc2 Nd1 Ne7 Nc3 Rc1+ Kf2 Nc6 Nd1 Rb1 Ke2 Rxb3 Ke3 Rb4 Nc3 Ne7 " +
    "Ne2 Nf5+ Kf2 g5 g4 Nd6 Ng1 Ne4+ Kf1 Rb1+ Kg2 Rb2+ Kf1 Rf2+ Ke1 Ra2 Kf1 Kg7 Re3 Kg6 Rd3 f6 Re3 " +
    "Kf7 Rd3 Ke7 Re3 Kd6 Rd3 Rf2+ Ke1 Rg2 Kf1 Ra2 Re3 e5 Rd3 exd4 Rxd4 Kc5 Rd1 d4 Rc1+ Kd5"],
  ["1921-11","A","B",
    "d4 d5 Nf3 e6 c4 Nf6 Bg5 Nbd7 e3 Be7 Nc3 O-O Rc1 Re8 Qc2 c6 Bd3 dxc4 Bxc4 Nd5 Bxe7 Rxe7 O-O Nf8 " +
    "Rfd1 Bd7 e4 Nb6 Bf1 Rc8 b4 Be8 Qb3 Rec7 a4 Ng6 a5 Nd7 e5 b6 Ne4 Rb8 Qc3 Nf4 Nd6 Nd5 Qa3 f6 " +
    "Nxe8 Qxe8 exf6 gxf6 b5 Rbc8 bxc6 Rxc6 Rxc6 Rxc6 axb6 axb6 Re1 Qc8 Nd2 Nf8 Ne4 Qd8 h4 Rc7 Qb3 " +
    "Rg7 g3 Ra7 Bc4 Ra5 Nc3 Nxc3 Qxc3 Kf7 Qe3 Qd6 Qe4 Ra4 Qb7+ Kg6 Qc8 Qb4 Rc1 Qe7 Bd3+ Kh6 Rc7 " +
    "Ra1+ Kg2 Qd6 Qxf8+"],
  ["1921-14","B","A",
    "e4 e5 Nf3 Nc6 Bb5 Nf6 O-O d6 d4 Bd7 Nc3 Be7 Bxc6 Bxc6 Qd3 exd4 Nxd4 Bd7 Bg5 O-O Rae1 h6 Bh4 " +
    "Nh7 Bxe7 Qxe7 Nd5 Qd8 c4 Re8 f4 c6 Nc3 Qb6 b3 Rad8 Kh1 Nf6 h3 Bc8 Rd1 Re7 Rfe1 Rde8 Re2 Qa5 " +
    "Rf1 Qh5 Kg1 a6 Rff2 Qg6 Rf3 Qh5 f5 Qh4 Kh2 Ng4+ Kh1 Ne5 Qd2 Nxf3 Nxf3 Qf6 a4 g6 fxg6 fxg6 Re3 " +
    "Bf5 Qd3 g5 Nd2 Bg6 b4 Qe6 b5 axb5 axb5 Ra8 Qb1 Qe5 Qe1 Kh7 bxc6 bxc6 Qg3 Qxg3 Rxg3 Ra3 Kh2 Rb7 " +
    "c5 dxc5 Nc4 Ra1 Ne5 Rc1 h4 Re7 Nxc6 Re6 Nd8 gxh4 Rd3 Rf6 Rd7+ Kh8 Nd5 Rff1 Kh3 Bxe4"],
  ["1927-01","A","C",
    "e4 e6 d4 d5 Nc3 Bb4 exd5 exd5 Bd3 Nc6 Ne2 Nge7 O-O Bf5 Bxf5 Nxf5 Qd3 Qd7 Nd1 O-O Ne3 Nxe3 Bxe3 " +
    "Rfe8 Nf4 Bd6 Rfe1 Nb4 Qb3 Qf5 Rac1 Nxc2 Rxc2 Qxf4 g3 Qf5 Rce2 b6 Qb5 h5 h4 Re4 Bd2 Rxd4 Bc3 " +
    "Rd3 Be5 Rd8 Bxd6 Rxd6 Re5 Qf3 Rxh5 Qxh5 Re8+ Kh7 Qxd3+ Qg6 Qd1 Re6 Ra8 Re5 Rxa7 c5 Rd7 Qe6 " +
    "Qd3+ g6 Rd8 d4 a4 Re1+ Kg2 Qc6+ f3 Re3 Qd1 Qe6 g4 Re2+ Kh3 Qe3 Qh1 Qf4 h5 Rf2"],
  ["1927-11","A","C",
    "d4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 e3 c6 Nf3 Qa5 Nd2 Bb4 Qc2 dxc4 Bxf6 Nxf6 Nxc4 Qc7 a3 Be7 Be2 O-O " +
    "O-O Bd7 b4 b6 Bf3 Rac8 Rfd1 Rfd8 Rac1 Be8 g3 Nd5 Nb2 Qb8 Nd3 Bg5 Rb1 Qb7 e4 Nxc3 Qxc3 Qe7 h4 " +
    "Bh6 Ne5 g6 Ng4 Bg7 e5 h5 Ne3 c5 bxc5 bxc5 d5 exd5 Nxd5 Qe6 Nf6+ Bxf6 exf6 Rxd1+ Rxd1 Bc6 Re1 " +
    "Qf5 Re3 c4 a4 a5 Bg2 Bxg2 Kxg2 Qd5+ Kh2 Qf5 Rf3 Qc5 Rf4 Kh7 Rd4 Qc6 Qxa5 c3 Qa7 Kg8 Qe7 Qb6 " +
    "Qd7 Qc5 Re4 Qxf2+ Kh3 Qf1+ Kh2 Qf2+ Kh3 Rf8 Qc6 Qf1+ Kh2 Qf2+ Kh3 Qf1+ Kh2 Kh7 Qc4 Qf2+ Kh3 " +
    "Qg1 Re2 Qf1+ Kh2 Qxf6 a5 Rd8 a6 Qf1 Qe4 Rd2 Rxd2 cxd2 a7 d1=Q a8=Q Qg1+ Kh3 Qdf1+"],
  ["1927-21","A","C",
    "d4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 e3 Be7 Nf3 O-O Rc1 a6 a3 h6 Bh4 dxc4 Bxc4 b5 Be2 Bb7 O-O c5 dxc5 " +
    "Nxc5 Nd4 Rc8 b4 Ncd7 Bg3 Nb6 Qb3 Nfd5 Bf3 Rc4 Ne4 Qc8 Rxc4 Nxc4 Rc1 Qa8 Nc3 Rc8 Nxd5 Bxd5 Bxd5 " +
    "Qxd5 a4 Bf6 Nf3 Bb2 Re1 Rd8 axb5 axb5 h3 e5 Rb1 e4 Nd4 Bxd4 Rd1 Nxe3"],
  ["1927-32","C","A",
    "d4 Nf6 c4 e6 Nc3 d5 Bg5 Nbd7 e3 c6 cxd5 exd5 Bd3 Be7 Nge2 O-O Ng3 Ne8 h4 Ndf6 Qc2 Be6 Nf5 Bxf5 " +
    "Bxf5 Nd6 Bd3 h6 Bf4 Rc8 g4 Nfe4 g5 h5 Bxe4 Nxe4 Nxe4 dxe4 Qxe4 Qa5+ Kf1 Qd5 Qxd5 cxd5 Kg2 Rc2 " +
    "Rhc1 Rfc8 Rxc2 Rxc2 Rb1 Kh7 Kg3 Kg6 f3 f6 gxf6 Bxf6 a4 Kf5 a5 Re2 Rc1 Rxb2 Rc5 Ke6 e4 Bxd4 " +
    "Rxd5 Bc3 Rxh5 a6 Bc7 Be1+ Kg4 Rg2+ Kh3 Rf2 Kg4 Rg2+ Kh3 Rf2 f4 Rf3+ Kg2 Rf2+ Kh3 Rf3+ Kg2 Rf2+ " +
    "Kg1 Rc2 Bb6 Rc4 Kg2 g6 Re5+ Kd7 h5 gxh5 Kf3 h4 Rh5 Rc3+ Kg4 Rc4 Kf5 Bxa5 Rh7+ Kc6 Bxa5 Rc5+ " +
    "Ke6 Rxa5 f5 Ra3 f6 Rf3 f7 b5 Rh5 h3 Rf5 Rxf5 exf5"],
  ["1927-34","C","A",
    "d4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 e3 c6 a3 Be7 Nf3 O-O Bd3 dxc4 Bxc4 Nd5 Bxe7 Qxe7 Ne4 N5f6 Ng3 c5 " +
    "O-O Nb6 Ba2 cxd4 Nxd4 g6 Rc1 Bd7 Qe2 Rac8 e4 e5 Nf3 Kg7 h3 h6 Qd2 Be6 Bxe6 Qxe6 Qa5 Nc4 Qxa7 " +
    "Nxb2 Rxc8 Rxc8 Qxb7 Nc4 Qb4 Ra8 Ra1 Qc6 a4 Nxe4 Nxe5 Qd6 Qxc4 Qxe5 Re1 Nd6 Qc1 Qf6 Ne4 Nxe4 " +
    "Rxe4 Rb8 Re2 Ra8 Ra2 Ra5 Qc7 Qa6 Qc3+ Kh7 Rd2 Qb6 Rd7 Qb1+ Kh2 Qb8+ g3 Rf5 Qd4 Qe8 Rd5 Rf3 h4 " +
    "Qh8 Qb6 Qa1 Kg2 Rf6 Qd4 Qxd4 Rxd4 Kg7 a5 Ra6 Rd5 Rf6 Rd4 Ra6 Ra4 Kf6 Kf3 Ke5 Ke3 h5 Kd3 Kd5 " +
    "Kc3 Kc5 Ra2 Kb5 Kb3 Kc5 Kc3 Kb5 Kd4 Rd6+ Ke5 Re6+ Kf4 Ka6 Kg5 Re5+ Kh6 Rf5 f4 Rc5 Ra3 Rc7 Kg7 " +
    "Rd7 f5 gxf5 Kh6 f4 gxf4 Rd5 Kg7 Rf5 Ra4 Kb5 Re4 Ka6 Kh6 Rxa5 Re5 Ra1 Kxh5 Rg1 Rg5 Rh1 Rf5 Kb6 " +
    "Rxf7 Kc6 Re7"],
];

const stats = () => ({checked:0,matched:0,critical:0,hits:0});
function summarize(games) {
  const t = stats();
  for (const game of games) for (const key of Object.keys(t)) t[key] += game[key];
  t.scans = games.filter(game => game.checked >= 6).length;
  t.enough = t.scans >= 3 && t.checked >= 30 && t.critical >= 8;
  // Integer arithmetic keeps the SQL 90% boundaries exact. A flag is for review only.
  t.flag = t.enough && 10*t.matched >= 9*t.checked && 10*t.hits >= 9*t.critical;
  return t;
}

async function checkRule() {
  const sql = (await readFile(new URL("../supabase/migrations/20261222013300_fair133.sql",import.meta.url),"utf8"))
    .replace(/\s+/g,"").toLowerCase();
  assert.ok(sql.includes("count(*)filter(where(stats->>'checked')::int>=6)scans"));
  assert.ok(sql.includes("fromsamplesgroupbyplayer,engine") && sql.includes("jointrendstusing(player,engine)"));
  assert.ok(sql.includes("t.scans>=3andt.checked>=30andt.critical>=8andt.matched>=0.90*t.checkedandt.hits>=0.90*t.critical"));
  const line = (checked,matched,critical,hits) => ({checked,matched,critical,hits});
  const ten = line(10,9,3,3), third = line(10,9,4,3);
  const flag = (...games) => summarize(games).flag;
  assert.equal(flag(ten,ten,third),true);                      // 27/30 and 9/10
  assert.equal(flag(ten,ten,line(10,8,4,3)),false);           // 26/30
  assert.equal(flag(ten,line(10,9,3,2),third),false);         // 8/10
  assert.equal(flag(ten,ten,line(10,9,2,2)),true);           // 8 critical
  assert.equal(flag(ten,ten,line(10,9,1,1)),false);          // 7 critical
  assert.equal(flag(ten,ten,line(9,9,4,4)),false);           // 29 checked
  const high = line(15,15,5,5);
  assert.equal(flag(high,high,line(5,5,5,5)),false);          // two qualifying games
  assert.equal(flag(high,high,line(6,6,5,5)),true);
  assert.equal(flag(high),false);
}

// Isolate the original browser worker globals in a dedicated Node thread.
// Use the original 10.0.2 UCI options. Both engines share the same production
// sampling, legal replay and depth-9 MultiPV comparison code.
function baseline() {
  const thread = new Worker(new URL(import.meta.url));
  thread.on("message",data => thread.onmessage?.({data}));
  thread.on("error",error => thread.onerror?.(error));
  return thread;
}

async function run() {
  await checkRule();
  const {Chess} = await import("../assets/chess.mjs");
  const {engineId,sample,exchange,compare,initialize133} = await import("../supabase/worker129/engine.mjs");
  const {makeWorker} = await import("../supabase/worker129/stockfish.mjs");
  assert.equal(engineId,"stockfish-19.0.2-lite-single");
  const games = fixtures.map(([label,w,b,san]) => {
    const board = new Chess();
    const moves = san.split(" ").map(move=>board.move(move,{strict:true}).lan);
    assert.ok(moves.length>=32);
    const rows = sample(moves);
    assert.ok(rows.length > 0 && rows.every(row=>row.ply>20));
    for (const side of ["w","b"]) assert.ok(rows.filter(r=>r.side===side).length<=18);
    return {label,w,b,moves,rows};
  });
  const total = games.reduce((n,g)=>n+g.rows.length,0);
  assert.equal(total,323);
  const reports = [];
  for (const name of ["legacy",engineId]) {
    const worker = name==="legacy" ? baseline() : makeWorker();
    const histories = {A:[],B:[],C:[]};
    try {
      if (name==="legacy") {
        let identified = false;
        await exchange(worker,["uci"],line=>{
          if (line==="id name Stockfish 2019-08-15 Multi-Variant") identified=true;
          return line==="uciok";
        });
        assert.ok(identified,"Wrong legacy engine");
        await exchange(worker,["setoption name MultiPV value 2","isready"],line=>line==="readyok");
      } else await initialize133(worker);
      for (const game of games) {
        const counts = {w:stats(),b:stats()};
        for (const row of game.rows) {
          const choice = await compare(worker,game.moves,row);
          if (!choice) continue;
          assert.equal(choice.ply,row.ply);
          assert.equal(choice.played,game.moves[row.ply-1]);
          assert.equal(choice.matched,choice.best===choice.played);
          assert.equal(choice.critical,choice.gap>=80);
          assert.ok(choice.gap>=15 && choice.gap<=250);
          assert.ok(new Chess(row.fen).moves({verbose:true}).some(move=>move.lan===choice.best));
          const s = counts[row.side];
          s.checked++;
          s.matched += Number(choice.matched);
          s.critical += Number(choice.critical);
          s.hits += Number(choice.matched && choice.critical);
        }
        for (const side of ["w","b"]) histories[game[side]].push(counts[side]);
      }
    } finally { await worker.terminate(); }

    let eligibleWindows = 0, reviewFlags = 0, positiveControls = 0;
    for (const [player,history] of Object.entries(histories)) {
      const summary = summarize(history);
      console.log(name,player,JSON.stringify(summary));
      // Check every contiguous history, including partial histories. These
      // overlapping windows are regression checks, not independent trials.
      for (let i=0;i<history.length;i++) for (let end=i+1;end<=history.length;end++) {
        const window = history.slice(i,end);
        const s = summarize(window);
        if (s.enough) eligibleWindows++;
        if (s.flag) reviewFlags++;
        // Synthetic perfect matches, retaining real per-game denominators.
        const control = window.map(g=>({...g,matched:g.checked,hits:g.critical}));
        if (summarize(control).flag) positiveControls++;
      }
    }
    const {checked,matched,critical,hits} = summarize(Object.values(histories).flat());
    const report = {name,games:games.length,sampled:total,checked,matched,critical,hits,eligibleWindows,reviewFlags,positiveControls};
    console.log("Calibration",JSON.stringify(report));
    reports.push(report);
    assert.ok(eligibleWindows>0,"No eligible repeated-game histories");
    assert.equal(positiveControls,eligibleWindows);
    assert.equal(reviewFlags,0,"Unexpected review flag on a pre-engine championship history");
  }
  const [before,after] = reports;
  assert.deepEqual([before.checked,before.matched,before.critical,before.hits],[166,78,36,28]);
  assert.deepEqual([after.checked,after.matched,after.critical,after.hits],[135,84,38,33]);
  assert.equal(after.eligibleWindows,18);
  console.log("Change in matching percentage points",{
    all:+(100*(after.matched/after.checked-before.matched/before.checked)).toFixed(2),
    critical:+(100*(after.hits/after.critical-before.hits/before.critical)).toFixed(2)
  });
  console.log("Small historical regression sample only. No population false-positive estimate or automatic penalty.");
}

if (isMainThread) await run();
else {
  globalThis.onmessage = null;
  globalThis.postMessage = data => parentPort.postMessage(data);
  globalThis.close = () => parentPort.close();
  await import("../assets/stockfish.js");
  parentPort.on("message",data=>globalThis.onmessage({data}));
}
