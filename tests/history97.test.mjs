import test from "node:test";
import assert from "node:assert/strict";
import {Chess} from "../assets/chess.mjs";
import {isMatch, localReviews, saveImport, savePractice} from "../match-history97.js";

const member = {id:"a1",rated:true,result:"1-0",reason:"Checkmate",white:true};
const practice = {pgn:"1. e4 e5 2. d4",stamp:123,result:"*",side:"w",name:"Practice"};
const store = new Map();
globalThis.window = {academyLocalProfile:"alpha"};
globalThis.localStorage = {
  setItem:(k,v)=>store.set(k,v), getItem:k=>store.get(k)??null
};

test("Rated, casual, friend, former opponent and legacy lobby results stay visible", () => {
  for (const row of [member, {...member,rated:false,kind:"friend"}, {...member,result:"0-1",opponent:null},
    {...member,reason:"Agreement",result:"1/2-1/2"}, {...member,rated:undefined}]) assert.ok(isMatch(row));
  for (const excluded of [{result:"*"}, {result:"cancelled"}, {aborted:true}, {reason:"Game aborted"},
    {reason:"Cancelled"}, {source:"local"}, {kind:"bot"}, {mode:"practice"}, {bot:true}, {imported:true},
    {waiting:true}, {id:null}, {pgn:"1. d4"}]) assert.equal(isMatch({...member,...excluded}),false);
  assert.equal(isMatch(practice),false);
});

test("Retain existing local practice and imported main lines separately, scoped to one player", () => {
  store.set("gm-practice78:alpha",JSON.stringify([practice]));
  const game=new Chess();
  game.loadPgn('[White "PrivateName"]\n[Result "1-0"]\n\n1. e4 {private notes} e5 2. Bc4 Nc6 1-0');
  for(let i=0;i<2;i++)saveImport(game,"b",game.history({verbose:true}));
  const {rows}=localReviews();
  assert.deepEqual(rows.map(r=>r.type),["Import","Practice"]);
  assert.equal(rows[1].pgn,practice.pgn);
  assert.equal(rows[0].side,"b");
  assert.doesNotMatch(rows[0].pgn,/PrivateName|private notes/);
  const copy=new Chess();
  copy.loadPgn(rows[0].pgn);
  assert.deepEqual(copy.history(),game.history());
  assert.equal(copy.getHeaders().Result,"1-0");
  window.academyLocalProfile="guest";
  assert.deepEqual(localReviews().rows,[]);
  savePractice(practice);
  assert.equal(localReviews().rows.length,1);
  window.academyLocalProfile="alpha";
  assert.equal(localReviews().rows.length,2);
});

test("Custom starting positions survive review, even with storage unavailable", () => {
  window.academyLocalProfile="bravo";
  const game=new Chess("4r1k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1");
  game.move("Re1#");
  localStorage.setItem=()=>{throw Error("No space")};
  saveImport(game,"b",game.history({verbose:true}));
  const {rows,temporary}=localReviews();
  assert.equal(temporary,true);
  const copy=new Chess();
  copy.loadPgn(rows[0].pgn);
  assert.equal(copy.fen(),game.fen());
  assert.ok(copy.isCheckmate());
});
