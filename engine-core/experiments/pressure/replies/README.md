# Which threats did the model overlook?

[Full trial](../README.md) · [Selection rule](plan.md) · [Searches](raw.json) · [All scores](scores.json)

On the six optimistic lines there are 24 predicted opponent turns.
Use the complete game history to each initial decision and then
the compact model's own continuation for up to eight plies. These
predictions do not describe the actual game after that decision.

For each predicted reply, compare it to the unrestricted native
Stockfish 19 choice with independent single-move searches.
Seven forecasts trailed by 100 cp or more at 240,000 nodes.
Six still did at 1.2 million. Five of the six alternatives were
quiet moves. The one that failed confirmation was 20…Rxh3 in
round one. Its advantage over 20…gxf3 went from +129 to −30 cp.
Full histories, repeated positions and multiple replies from the
same forecast make these dependent observations.

## Does a fresh search find them?

We gave the opponent's turn directly to each of three native
Crownforge builds at both 150,000 and 600,000 nodes. These are
follow-up searches on the seven flagged positions, with no hints.
The pre-trial control and the draft after integration of build
369 agreed on all 14 choices. No build matched any of the five
quiet reference choices. Exact agreement overstates the problem.
We [checked all the other moves](extra.json) with the same
1.2-million-node budget. At 24.Qd4, the model's own 24.Qf5
was rated 14 cp higher. Exclude that case from the priority list.

| Round and predicted reply | Better option | Reference gap in cp | Control at 600k | Compact at 600k | Gap to better of these two in cp |
| --- | --- | ---: | --- | --- | ---: |
| 1 · 17…Nd3 | g4 | 500 | c4 | c4 | 196 |
| 5 · 22.g5 | b6 | 251 | Qd4 | Rc1 | 227 |
| 6 · 22.Qh8+ | Bd5 | 190 | Qh8+ | Qh8+ | 190 |
| 6 · 23.Nfe5+ | Qh5 | 231 | Nfe5+ | Nfe5+ | 231 |

The last two examples belong to the same forecast. All scores
are for the player to move. In the remaining capture example
all builds switched from 23…Rxh3 at 150k to 23…Bxh3 at 600k.
The stronger move was worth an estimated 600 cp more. The results
motivate testing quiet threats and defender removal. They do not
justify hard-coding the positions, adding the scores together or
inferring an Elo difference. No new games or puzzles were counted.

## Reproduction

Run from the project root. Use the [same toolchain and pinned
opponents](../REPRODUCE.md). Keep P, C, REF, D and W from that
procedure. Use a clean temporary directory for integration.
The earlier comparison is pinned to its original build. The third
search executable includes the 369 update.

```bash
R="$D/replies"
export PYTHONPATH="$PWD/$D${PYTHONPATH:+:$PYTHONPATH}"
mkdir "$W/integrated"
git archive 5673da5ef489949e3f348804ec9271dd829e08a1 -- engine-core/{build.rs,kpk_gen.rs,kppk_gen.rs,major_gen.rs,major_index.rs,Cargo.toml,Cargo.lock,book,net,weights,src,tests,examples} | tar xf - --strip-components=1 -C "$W/integrated"
bash "$D/build.sh" "$W/integrated"
I="$W/integrated/target/release/uci"
python3 "$R/replies.py" --audit "$R/raw.json" | cmp - "$R/summary.json"
python3 "$R/fresh.py" --audit | cmp - "$R/observed.json"
python3 "$R/options.py" --audit | cmp - "$R/scores.json"
python3 "$R/replies.py" "$REF" | cmp - "$R/raw.json"
python3 "$R/fresh.py" "$P" "$C" "$I" | cmp - "$R/fresh.json"
python3 "$R/options.py" "$REF" | cmp - "$R/extra.json"
```

## Independent draws

We verified the [round 160 pair](https://github.com/eqqorin/grandmaster-academy/blob/7f4239fae9dbe07158bdd2ad8930f1ce6152ec7f/engine-core/experiments/initiativeplay/second-b.pgn)
and the [round 75 and 76 pairs](https://github.com/eqqorin/grandmaster-academy/blob/ab006985da1b4f11c78f64dabd03f371519ea1d8/engine-core/experiments/breakthrough/finish-reserve-1.pgn)
from separate studies. At 1,000 ms each per turn, the activity trial
drew as White after 122 moves by the fifty-move rule. Build 369 drew
as Black after 43.Qf7+ by threefold repetition. Both lost their
color-reversed games. All turns after the shared openings had a
positive node count and depth. Do not add these games to our archive.

Check the recorded hashes, replay every game, and compare the two
studies' development books separately to the pressure book after
plies eight and sixteen, allowing reflections. No diagram matched.
The two commits linked above must be available in your local clone.
Use Python assertions enabled.

```bash
python3 "$R/verify_activity.py" "$REF" "$D" | cmp - "$R/round-160.json"
python3 "$R/verify_finish.py" "$REF" "$D" | cmp - "$R/round-75.json"
```
