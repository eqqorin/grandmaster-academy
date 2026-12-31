import {readFileSync} from 'node:fs';
import {initSync, play_position} from '../src/engine/wasm/gma_engine.js';
import {restorePractice} from '../practice-history177.js';
import {Chess} from '../assets/chess.mjs';

initSync({module:readFileSync(new URL('../src/engine/wasm/gma_engine_bg.wasm',import.meta.url))});

export function choosePracticeMove(fen,snapshot) {
  const history = snapshot ? restorePractice(Chess,snapshot).history({verbose:true}).map(m=>m.before) : [];
  return play_position(fen,history,4,3000,undefined,false,0).bestMove ?? null;
}
