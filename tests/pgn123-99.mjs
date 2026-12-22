import test from "node:test";
import assert from "node:assert/strict";
import {readPgn123,splitPgn123,parsePgn123} from "../pgn123.js";
import {Chess} from "../assets/chess.mjs";

const game='[Event "Private"]\n[White "Player"]\n\n1. e4 {Comment} e5 2. Nf3 (2. d4) Nc6 *';
test("Import PGN and keep just the main line",()=>{
  const imported=parsePgn123(game,240);
  assert.deepEqual(imported.game.history(),["e4","e5","Nf3","Nc6"]);
  assert.doesNotMatch(imported.game.pgn(),/Private|Player|Comment|d4/);
  assert.equal(imported.history[0].before,new Chess().fen());
});

test("Split collections without mistaking annotations for games",()=>{
  const first=game.replace("{Comment}",'{Comment\n[Event "Example"]\n1-0\n}');
  const games=splitPgn123("\uFEFF"+(first+"\n\n"+game).replaceAll("\n","\r\n"));
  assert.deepEqual(games,[first,game]);
  assert.deepEqual(splitPgn123("1. d4 d5 1-0\n\n1. e4 e5 *"),["1. d4 d5 1-0","1. e4 e5 *"]);
  assert.throws(()=>splitPgn123("1. d4 *\n".repeat(101)),/100 games/);
});

test("Respect a black-to-move start, the supplied position check and the move limit",()=>{
  const fen="4r1k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1";
  const from='[SetUp "1"]\n[FEN "'+fen+'"]\n\n1... Re1# 0-1';
  const parsed=parsePgn123(from,240);
  assert.equal(parsed.history[0].before,fen);
  assert.equal(parsed.game.isCheckmate(),true);
  assert.equal(parsed.game.getHeaders().Result,"0-1");
  assert.throws(()=>parsePgn123(from,240,()=>{throw Error();}),/starting position/);
  assert.throws(()=>parsePgn123(game,3),/3 half-moves/);
});
test("Reject invalid games before replacing an existing line",()=>{
  assert.throws(()=>parsePgn123("1. e4 e4",240),/illegal/);
  assert.throws(()=>parsePgn123('[Event "Game"]\n\n*',240),/No moves/);
  assert.throws(()=>parsePgn123('[Variant "Crazyhouse"]\n\n1. e4 *',240),/standard chess/);
  assert.throws(()=>parsePgn123("x".repeat(100001),240),/100,000/);
});
test("File type, size and read failures produce bounded local errors",async()=>{
  const file={name:"Game.PGN",size:500,text:async()=>game};
  assert.deepEqual(await readPgn123(file),[game]);
  assert.deepEqual(await readPgn123({...file,name:"game.txt"}),[game]);
  await assert.rejects(readPgn123({...file,name:"game.exe"}),/\.pgn/);
  await assert.rejects(readPgn123({...file,size:1000001,text:()=>assert.fail()}),/1 MB/);
  await assert.rejects(readPgn123({...file,text:async()=>""}),/empty/);
  await assert.rejects(readPgn123({...file,text:async()=>{throw Error("Private");}}),/Couldn’t read/);
});
