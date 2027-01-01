# Crownforge engine release and king-safety trial

The [website build](https://github.com/eqqorin/grandmaster-academy/pull/281)
improves three-piece endings and search speed. **Keep the experimental
king-pressure rule out of the release.** Neither build beat Stockfish 19.

The [longer tests](longer/README.md) add four more Stockfish games,
including both colors from the normal start at one second per move,
and an independent comparison of firstpass with the website build.

## Website build

A compact table generated in Rust at compile time tracks conversion and
draws in king-and-pawn versus king. The search uses the table only when
the root has that exact material. It respects the halfmove clock and
does not report a table win as a forced mate. The other changes speed up
sliding attacks and exchanges, test quiet check candidates before making
moves, preserve defensive search depth near mate and choose a legal
fallback when no depth finishes. The neural weights remain unchanged.

| Browser or native test | Previous site | Release |
| --- | ---: | ---: |
| Only winning move at depth one, 512 positions | 386 | 512 |
| Only drawing defense at depth one, 512 positions | 292 | 512 |
| First moves matching the tactical bank at 10,000 nodes | 1,149 / 1,279 | 1,149 / 1,279 |
| Wall time for 192 browser-module searches, ms | 4,522.08 | 3,961.01 |

The independent [endgame sample](pawns.json) uses a fixed random seed
and Syzygy WDL to label the legal moves. Each position has at least three
legal moves and exactly one winning move or one draw against a winning
pawn. Positions with immediate promotions and positions in check are
excluded. This is a targeted check. It does not represent general play.
The [timing check](speed.json) alternated the order of two WASM modules
in Node on CPU 5. It used 48 positions, a 12,000-node ceiling, one
warm-up round and four measured rounds. Every compared answer, score,
depth, PV and node count agreed. Total time fell 12.4% in this run.
Wall time varies by host.

The [release source](https://github.com/eqqorin/grandmaster-academy/commit/99034e77f8cf17ddd98698daa6223b7e78409308)
passed 64 native tests including both perft suites, Clippy with warnings
denied, 25 Node tests, [browser parity](parity.log) on 1,279 positions
and production asset staging. The initial training fixture needed the
explicit offline executable path. The production scorer and browser
tests use no external engine.

## Development games

| Build | Opponent | Wins | Draws | Losses |
| --- | --- | ---: | ---: | ---: |
| [Website update](release-parent.pgn) | Previous website | 9 | 6 | 9 |
| [Website update](release-external.pgn) | Stockfish 19 | 0 | 0 | 8 |
| [King pressure](initiative-parent.pgn) | Firstpass | 13 | 33 | 18 |
| [King pressure](initiative-external.pgn) | Stockfish 19 | 0 | 0 | 16 |

[Schedule](PLAN.md) · [Native identities](builds.json) · [Results and timings](matches.json) · [Stockfish check](verified.json) · [Independent replay](replay.json)

All 24 reference games ended by checkmate. Stockfish ran offline with
the original full network, Skill Level 20, strength limiting disabled
and pondering off. Each side had one search thread with 150 ms requested
per turn. Timed matches ran serially on CPU 6 on a shared host. Some
other local checks ran concurrently. The website update completed
every one of its 322 searches. The experimental build missed depth one
once in 752 turns, in round 91 on 21...fxe5 (64 nodes, 210.21 ms).
The game remains in the record.

These are development games. The [subtotal](series.json) combines
the [previous archive](../quietpairs/series.json) and only the 24 new
reference games. It excludes parallel studies. Offsets 56–87 were used
here only for internal play and may overlap other development plans.
Offsets 88–95 and 108–111 were used against Stockfish, and offsets
96–107 against the website baseline. Do not reuse these as held-out
tests. No Elo conclusion follows.

## Quiet knight and king pressure trial

The old [trace](trace) shows 12.Nb5 first leading after long castling
at 219,068 nodes, beyond the 89,024 nodes spent in the original game.
The broad ordering pilot and the narrower knight pilot both still
castled at the original node count. At depth eight both preferred
12.Nb5 after castling. The added coverage evaluation considers potential
checks, protected contact checks and overlapping attacks near the king
while a queen remains. It changed the root choice to 11...Nxe3 within
the original budget. The previous website also found that move.

On the [tactical comparison](checks.json), the combined trial gained
five answers and lost nine against firstpass. It finished behind in
twelve opening pairs, level in thirteen and ahead in seven. The ten
archived opening errors informed development and cannot establish a
strength gain.

## Reviewing the eight release losses

The [review](review.json) screened the first twelve post-opening
decisions per game at 40,000 Stockfish nodes per search. For the largest
estimated loss in each game it rechecked the played move and candidate
alternatives at 600,000 nodes each. These are engine estimates.

In round 109 as Black, 13...Bxf2+ allowed 14.Rxf2 Qxd3 15.Qe1+.
The reference rated the sacrifice at −524 centipawns, 13...O-O at −14
and 13...Be6 at −22. The [website build](decisions.json) reproduced
all eight selected moves at their recorded node budgets. It missed
the checking reply at both 91,520 and 240,000 nodes, then chose Be6
at 1.2 million. [Firstpass](decisions-firstpass.json) castled at all
three budgets. Use the position to test search of checking replies
after sacrifices. These eight positions are no longer independent tests.

## Reproduction

Use Python with python-chess 1.11.2, Node 24, Rust 1.101.0 and
wasm-bindgen 0.2.100. Work from the repository root. Set E to
engine-core/experiments/initiative, P to the [firstpass](../firstpass/REPRODUCE.md)
scratch crate (the trial directory), W to a fresh scratch directory, SF to the verified
offline reference and TB to the directory containing KPvK.rtbw.
Use separate checkouts of d4134dd and 99034e7 as OLD and NEW. Keep
each wasm directory beside its original sharedTable.js.

```sh
python3 "$E/build.py" "$P" "$W/trial"
python3 "$E/pressure.py" "$W/trial"
RUSTFLAGS='-C target-cpu=native' cargo build --locked --manifest-path "$W/trial/Cargo.toml" --release --bin uci
python3 "$E/check.py" "$W/trial/target/release/uci" > "$W/trial.json"
python3 "$E/pawns.py" "$TB" > "$W/wdl.json"
node "$E/pawns.mjs" "$W/wdl.json" "$OLD/src/engine/wasm" "$NEW/src/engine/wasm"
node "$E/speed.mjs" "$OLD/src/engine/wasm" "$NEW/src/engine/wasm"
python3 "$E/audit.py" "$SF"
node "$E/replay.mjs"
python3 "$E/review.py" "$SF" > "$W/review.json"
python3 "$E/retry.py" release "$NEW/engine-core/target/release/uci" > "$W/decisions.json"
python3 "$E/retry.py" initiative-parent "$P/target/release/uci" > "$W/decisions-firstpass.json"
```

For the knight pilot omit pressure.py. For the broad pilot also replace
the generated search/initiative.rs with broad.rs before building.
Trace instrumentation applies to a separate fresh copy via trace.py.
The [initial schedule digest](initial-hashes.txt) covers the first 22
lines of PLAN.md. The website schedule was appended separately.
