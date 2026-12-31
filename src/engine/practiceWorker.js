import init, {play_position} from './wasm/gma_engine.js';
const ready = init();
self.onmessage = async ({data}) => {
  try {
    await ready;
    self.postMessage(play_position(data.fen, data.history || [], 16, 450, undefined, true,
      Math.floor(Math.random() * 4294967296)).bestMove);
  } catch { self.postMessage(null); }
};
