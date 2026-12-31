# GMA Engine v0.2

Local, unrated chess practice in the GM Academy Study Room. This branch builds on the Milestone 1 bitboards, legal move generator, FEN parser and perft fixtures. It leaves the existing match, review and fair-play engines alone.

## 1. Evaluation

`src/eval.rs` implements Ronald Friederich's [PeSTO evaluation](https://www.chessprogramming.org/PeSTO%27s_Evaluation_Function). It uses separate material values and square bonuses for the middlegame and endgame. Knights and bishops count one phase unit, rooks two and queens four. Phase is capped at 24 even with promotions. The result is signed centipawns for the player on move.

## 2. Position keys

`src/tt.rs` generates a fixed sequence of 64-bit keys at compile time. Every move updates the piece keys, side, castling and en-passant file. Undo restores the previous key with the board. Repetition comparison drops an en-passant file when no legal capture exists. A search owns a 2 MiB, direct-mapped table with full-key checks, 16-byte entries, mate normalization and a separate halfmove-clock check. A packed move uses 6 source bits, 6 destination bits and 3 promotion bits.

## 3. Search

`src/search.rs` runs iterative deepening with alpha-beta negamax, mate-distance bounds, hash moves, MVV-LVA captures, promotions, two quiet killers per ply and side-specific history. Quiescence checks for stalemate and searches all legal evasions in check. Other quiet moves stop at the horizon. A second occurrence inside search scores zero. Actual Study Room games use chess.js threefold adjudication.

The worker uses the monotonic browser performance clock through wasm-bindgen. Native builds use Rust's monotonic clock. Search polls every 128 nodes and between iterations. Limits are 1–64 requested plies, 96 total plies including extensions, 8 million nodes and 10 seconds. A time budget is a target and can overshoot during scheduling or startup. Zero milliseconds selects the safety limits. An interrupted iteration keeps the last completed principal variation. Depth zero with a legal move means only the fallback was available. A proven mate can finish early.

## 4. WASM and browser

Use a current stable Rust toolchain, Node 22.12+ and npm. The only direct Rust dependency is the existing WASM-only wasm-bindgen 0.2.100. There are no new npm dependencies. The Study Room reuses the site's chess.js rules, board art, Chessground and Stockfish 19 Lite worker pool.

From the repository root, install missing prerequisites once.

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-pack --version 0.13.1 --locked
npm ci
```

The existing build script runs this command before the other site assets.

```sh
wasm-pack build ./engine-core --target web --release --out-dir ../src/engine/wasm --out-name gma_engine --no-pack --locked
```

The worker calls `search_position(fen, history_fens, max_depth, movetime_ms)`. Serve the JavaScript, WASM and generated snippets together. For a static checkout the runtime files are included on this branch. Rebuild after changing the Rust code. Use the adapter from a browser module.

```js
import { init, analyzePosition, terminate, GMA, STOCKFISH } from '/src/engine/engineAdapter.js';

const fen = '7k/8/5K2/8/8/8/8/5Q2 w - - 0 1';
await init({ engineId: GMA });
try {
  const result = await analyzePosition(fen, { depth: 4, movetime: 650, historyFens: [] });
  console.log(result);
} finally {
  terminate();
}
```

Call `init({ engineId: STOCKFISH })` to switch. In a game, initialize once per engine selection and terminate on reset or exit. Switching cancels pending work. GMA takes up to 1,024 prior FENs in chronological order, with an optional trailing root. Stockfish analyzes the supplied position. The Study Room sends up to 100 prior plies to GMA.

| Field | Meaning |
| --- | --- |
| bestMove, pv | UCI move or null, and a UCI move array |
| scoreCp | Side-to-move centipawns, null for a mate |
| mateIn | Signed moves to mate, zero if already mated, null otherwise |
| nodes, nps | Visited nodes including quiescence and interrupted work, and nodes per second |
| depth | Last completed iteration in plies |
| engineId | gma-engine-v0.2 or stockfish |

## 5. Verify and play

From the repository root run the following commands.

```sh
cargo test --manifest-path engine-core/Cargo.toml --locked
npm run build
node --test tests/engine-v02.mjs
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [Study Room practice](http://127.0.0.1:8000/study-room/#engine). Choose GMA Engine (Beta) or Stockfish. Changing sides starts a new game. Changing engines keeps the position. The practice board requests up to depth 12 and 650 ms per reply.

`tests/tactics.rs` replays mate and fork lines and checks both sides of a poisoned capture, draw handling, and signed mate distances. `tests/perft.rs` retains the original perft counts. The Node tests exercise the built WASM boundary and independently compare move counts and replay lines on 96 positions. Passing these fixtures does not establish an Elo rating or eliminate all horizon effects.
