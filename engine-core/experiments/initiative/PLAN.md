# Testing quiet knight threats and queen attacks

Start from the [firstpass](../firstpass/README.md) research crate.
Keep all of its learned terms, time, search and fallback settings.
The quiet-pair weights remain excluded. This is a development comparison.

| Candidate against | Book offsets | Pairs | Budget per player per turn |
| --- | --- | ---: | --- |
| Firstpass | 56–87 | 32 | 24,000 nodes |
| Stockfish 19 | 88–95 | 8 | 150 ms |

Use the [existing synthetic book](../rookrace/development.pgn), both
colors, no early stopping and no score adjudication. Use one search
thread per side. Run the reference matches serially on CPU 6 with
maximum skill, no strength limit and no pondering. Keep any missed
deadlines. Check legal play and outcomes by replay. Do not combine
internal points with results against Stockfish. No release or rating
decision can follow from this trial.

The first two ordering pilots, ten opening cases and tactical bank
are development data. The specific 11...O-O-O failure informed the
design. It is excluded from the new paired matches.

## Separate website release check

Compare the code-only release against main at d4134dd on twelve further
opening pairs at offsets 96–107, 12,000 nodes each. Recheck the entire
1,279-position tactical bank at 10,000 nodes per position. Use the same
native compiler for both. Compare native and browser responses. Test
the release separately against the same Stockfish 19 with four further
pairs at offsets 108–111 and 150 ms per move. All positions in these
matches are from the development book. Retain the original network.
