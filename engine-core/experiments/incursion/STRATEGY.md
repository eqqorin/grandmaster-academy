# Could Crownforge have survived round 45?

**White was already lost in the diagram.** In round 45 against full native Stockfish 19, Crownforge chose 58.Kd1. Black could force mate within three moves. Changing White's king move might have prolonged the game. Every legal choice still permits a forced mate within six Black moves.

```text
8/4pp1k/4n2p/4P2P/8/3q4/3N4/2K5 w - - 8 58
```

| White move | Black can force mate within | Terminal paths checked |
| --- | ---: | ---: |
| Kd1 | 3 | 4 |
| Ne4 | 4 | 17 |
| Nf1 | 4 | 11 |
| Kb2 | 5 | 29 |
| Nb1 | 5 | 12 |
| Nc4 | 5 | 20 |
| Nb3 | 6 | 5 |
| Nf3 | 6 | 56 |

For example, 58.Kd1 Nd4 59.e6 fxe6 60.Ke1 Qe2# is one continuation. The [certificate](strategy.json) fixes one legal Black response at each of 148 distinct positions. A search using the reference's principal variations as ordering hints supplied those responses. The [verifier](strategy.mjs) uses the site's chess library without an engine. It checks every legal White defense and all 154 paths end in checkmate. The values are upper bounds, with no assumption that Black always takes the shortest route. These are branches of one postgame analysis, not additional exercises or games.

[Expected output](strategy-check.json) is for a fresh board at the supplied diagram. From the repository root run the following offline check.

```bash
set -eo pipefail
E=engine-core/experiments/incursion
node "$E/strategy.mjs" | cmp - "$E/strategy-check.json"
```

The recorded full match PGN has SHA-256 `36de84740af7c724e9c98e3b7bcf846e4b8eb0d461306480b99c1f539c7e554b`. The diagram check cannot account for earlier repetitions. With the original PGN present, add `--game` to start from the recorded game and recover its history through ply 114.
