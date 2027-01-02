# Independent games after leaf calibration

Test the [locked weights](weights.rs) in the isolated firstpass search.
Keep all 28 global terms and both phases as selected on validation.
No further changes are permitted after [selection](selection.json).

Use the next 32 openings in the synthetic development book after the
[previous series](../raids/series.json). After the 16 book plies,
play 12 color-reversed pairs against native Stockfish 19 starting at
offset 120 and 20 pairs against firstpass starting at offset 132.
Play every scheduled game even if the candidate wins or stalls.
Run external games one at a time on CPU 6 with one thread, pondering
off and 150 ms requested per move on each side. No simultaneous local
experiments during that timed run. The internal match has two workers
and 24,000 nodes per move per engine.

Report both raw WDL and color-reversed pair outcomes. Use the existing
two-sided paired sign test as an exploratory diagnostic. Preserve all
timeouts, clock discrepancies and zero-node decisions. Any zero depth
or node count fails the separate search reliability check. Use both
legal replay programs and audit the earlier archive. Re-examine any
zero-search turn. No promotion, deployment or new puzzle credits.
Count an external win only after independent replay and retain the
complete paired record. These development games cannot certify
superiority.
