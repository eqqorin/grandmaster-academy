# GMA Engine v0.3

Local, unrated chess practice in the GM Academy Study Room. This branch builds on the Milestone 1 bitboards, legal move generator, FEN parser and perft fixtures. It leaves the existing match, review and fair-play engines alone.

## 1. Evaluation

`src/eval.rs` implements Ronald Friederich's [PeSTO evaluation](https://www.chessprogramming.org/PeSTO%27s_Evaluation_Function). It uses separate material values and square bonuses for the middlegame and endgame. Knights and bishops count one phase unit, rooks two and queens four. Phase is capped at 24 even with promotions. The result is signed centipawns for the player on move.

## 2. Position keys

`src/tt.rs` generates a fixed sequence of 64-bit keys at compile time. Every move updates the piece keys, side, castling and en-passant file. Undo restores the previous key with the board. Repetition comparison drops an en-passant file when no legal capture exists. A search owns a 2 MiB, direct-mapped table with full-key checks, 16-byte entries, mate normalization and a separate halfmove-clock check. A packed move uses 6 source bits, 6 destination bits and 3 promotion bits.

## 3. Search

The worker and the native UCI binary share the same iterative deepening search in `src/search.rs`.

- Principal variation search uses a full window for the first legal move, then scouts other moves with a one-point window. An improvement inside the parent window triggers a full-window search.
- Null-move pruning requires a non-PV node, at least four plies, non-pawn material, a legal move, no check and a static score at least beta. The probe costs one ply plus R = 3. A synthetic pass clears en passant, separates repetition history, and cannot nest or write to the table.
- Late move reductions start at the fourth legal move and depth three. The table uses 0.5 + ln(depth) × ln(move number) / 2.25, rounded down and bounded to leave one full ply. Checks, evasions, captures, promotions and killers are exempt. A reduced improvement is verified at full depth.
- Static exchange evaluation follows the least valuable legal attacker, updating rays after each exchange. It orders captures by expected material and resolves ties with MVV-LVA. Quiescence skips losing captures except for checks, promotions and evasions. SEE is a material heuristic and can miss a tactical sacrifice.
- Aspiration starts at ±25 cp after depth one. Failed bounds expand until the score is inside the window. The last completed line survives interruption. Checks extend the search by one ply, capped at eight extensions per path. At depth zero quiescence searches all evasions.
- A second occurrence inside search scores zero. The Study Room uses chess.js threefold adjudication.

The worker uses the monotonic browser performance clock through wasm-bindgen. Native builds use Rust's monotonic clock. Search polls every 64 nodes and between iterations. Browser limits are 1–64 requested plies, 96 total plies including extensions, 8 million nodes and 10 seconds. Search reserves 5% of the requested time, rounded down to whole milliseconds and capped at 40 ms, for scheduling and returning the result. A 650 ms request has a 618 ms internal target. OS or browser pauses can still cause overruns. Zero milliseconds selects the safety limits. An interrupted iteration keeps the last completed principal variation. Depth zero with a legal move means only the fallback was available. A proven mate can finish early.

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
| engineId | gma-engine-v0.3 or stockfish |

## 5. Verify and play

From the repository root run the following commands.

```sh
cargo test --manifest-path engine-core/Cargo.toml --locked
npm run build
node --test tests/engine-v03.mjs
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [Study Room practice](http://127.0.0.1:8000/study-room/#engine). Choose GMA Engine (Beta) or Stockfish. Changing sides starts a new game. Changing engines keeps the position. The practice board requests up to depth 12 and 650 ms per reply.

`tests/tactics.rs` replays mate and fork lines and checks both sides of a poisoned capture, draw handling, and signed mate distances. `tests/perft.rs` retains the original perft counts. The Node tests exercise the built WASM boundary and independently compare move counts and replay lines on 96 positions. Passing these fixtures does not establish an Elo rating or eliminate all horizon effects.

## 6. Native UCI

Run from the repository root. The native executable has no runtime dependency on Node or a browser.

```sh
cargo build --release --locked --manifest-path engine-core/Cargo.toml --bin uci
./engine-core/target/release/uci
```

For Windows, use `engine-core/target/release/uci.exe`. Select the release executable as a UCI engine in the match runner. For an interactive check, send the following commands and wait for `bestmove` before sending `quit`.

```text
uci
isready
ucinewgame
position startpos moves e2e4 c7c5
go movetime 650
```

The driver also accepts `position fen 7k/8/5K2/8/8/8/8/5Q2 w - - 0 1 moves f1g1 h8h7`, `go depth 4`, `go nodes 50000`, `go infinite`, `stop` and clock fields `wtime btime winc binc movestogo`. All times are milliseconds. The search thread reports depth, score, nodes, NPS, elapsed time and PV, then one best move. With no legal move it returns `0000`.

### Compare equal time budgets

With the Milestone 2 commit available in your Git history, create a separate baseline checkout and run the WASM comparison.

```sh
git worktree add --detach ../gma-m2 7c8bfdfa3e1fdd604c54c32ddfe7c2a756f4a181
node tests/engine-depth.mjs ../gma-m2/src/engine/wasm
```

The benchmark alternates engine order across six positions twice at depth 12 and 650 ms. It replays every returned line with chess.js. Compare completed depth and elapsed time separately. Selective search can look deeper while skipping some moves.

For a strength estimate use a varied opening suite, reverse colors for each opening, and use the same hardware, concurrency and time controls for both engines. Record the rating difference and uncertainty against a calibrated opponent pool. Self-play against an identical binary checks protocol behavior but cannot establish an absolute rating.
