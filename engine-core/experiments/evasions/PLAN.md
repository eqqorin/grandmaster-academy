# Search efficiency from the live build

Compare a candidate to daf8765, retaining its evaluation, weights,
move priorities and legal search tree. For a speed-only change require
all returned moves, scores, principal variations, node counts and depths
to match at 10,000 nodes on 1,279 nontrivial tactics. Include the existing
opening mistakes, three-piece sample and perft checks. Test both speed
and correctness on single-worker WebAssembly. Retain a speed change
only if faster in an order-balanced run at both 1,000 and 12,000 nodes
(48 positions, four measured rounds after warmup). Do not infer Elo.

Use the repository's timed five-opening smoke test against production.
Play the candidate against the firstpass research build in 24 pairs at
12,000 nodes from development book offsets 145–168. Play native full
Stockfish 19 in eight further pairs at offsets 169–176 on one thread
each, 150 ms per move, no strength limit, maximum skill, no pondering.
Keep every outcome, including slow turns. Replay before reporting.
These are development games only.

The first pilot shared the root accumulator and filtered checks. It
was barely faster in total at 12,000 nodes. Adding storage reuse made
the 12,000-node median faster but the total slower. Reject that build.
For the next pilot precompute whether moving a piece can expose the
king to check. Keep the two budgets and compare aggregate elapsed time
across three complete runs of each, to reduce the effect of pauses.
Include all trials in the report.

First-round timing on the shared host included large delays at
1,000 nodes. Also run the same comparisons with the main JS thread's
CPU time, once per budget, independently of aggregate wall time.

The pinned-square filter by itself failed the longer timing screen.
Try specializing the activity calculation for each piece type in this
build. Preserve evaluation terms and their order. Keep three runs at
each budget, with the same aggregate time criterion and tactical
checks. Also measure the JS thread separately. This is the last speed
pilot in this series. If it fails, retain only the first eligible
pilot. Report the longer budget as inconclusive if the difference is
small relative to run-to-run variation.

As an independent latency check after selecting the release, run both
actual modules inside a Chromium worker. Hold back the next 96
eligible FENs from the speed test. Use one warm-up round followed by
four measured rounds per budget, alternate order by position and
round, and check identical output at both budgets. Report this test
separately from the initial Node screen.

Follow up the 150 ms search failures with one extra normal-start pair.
Some quick games included a turn with zero nodes reported under load.
Keep them all. Play the website build at one second per move from move
one, once per color, with fresh processes and the same full reference
settings. Run serially after the timed book matches. Log and verify
this pair separately. Use the earlier review procedure to identify
the largest estimated early mistake for each of the 16 short games.
For each such position try the research baseline at the original
budget, and the release at ten times as many nodes. This is diagnosis,
not an independent test of strength.

After recording the draw as White in round 210, compare the first
32 Crownforge decisions at the recorded node counts against both
firstpass and the website candidate. Check alternatives at 200,000
Stockfish nodes. Play a separate follow-up pair with the website
candidate on the very same opening at 150 ms. Keep it separate
because this opening was selected for the result and used twice.
