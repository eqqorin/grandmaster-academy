# Evaluate the ending after a trade

Use live build 367 (8eff8e1) as the control. Its one- and two-pawn
solver is enabled only if the initial position already fits the solver.
Test the solver on entry through a capture during search. Preserve
all draw checks, search limits and the ordinary evaluator for positions
outside the solver. Use no third-party code or table on the site.

## Tests

Use offline Syzygy to label selected legal king and pawn versus king
and minor piece or rook positions. Require at least three legal moves
and a unique winning or drawing choice. Include both colors and
reflect no position twice. Compare choices and the scores of exchanges
at depths 1, 4 and 8. Retain any regressions. On the ordinary tactical
bank compare 1,279 positions at 10,000 nodes. Recheck both prior
pawn suites, repetition histories, the browser update and release tests.

## Play

Generate 144 balanced synthetic openings with seed 845269. Exclude
all prior development books, balanced8, twopawns/validation and
conversion/deeper and retest at plies 8 and 16. Use both colors from
each. Compare the solver change to 367 on offsets 0–31 at 12,000
nodes. Play full native Stockfish 19 on offsets 32–39 at 150 ms and
40–43 at 300 ms per move, then both colors from the standard start
at one second per move. One thread each with both engines bound to
the same CPU per pair. No pondering, handicaps or clock adjudication.
Retain all games, record actual overhead and verify each by two rules
implementations. These are development screens. They cannot establish
a general strength or Elo claim. Publish only a verified improvement.

## Separate defensive trial

Keep offsets 44–107 for a separate internal comparison of defensive
evaluation at 12,000 nodes, 108–115 for the same full reference at
150 ms and 116–119 at 300 ms. Check 22...Bd6 from the second draw
and the earlier five mistakes. Reserve 120–143 for follow-up. Keep
this work separate from the solver change.

## Freeze the defensive evaluation

Build the trial directly from 367. Award attacks on loose minor and
major pieces and attacks by a lower-valued piece. Count each target
once and use a small extra fork bonus. Separate immediate threats from
those to which the opponent can reply. Integrate linear coefficients
in the existing evaluation and tuner. Leave pawn targets, pressure
around the king and passed pawn bonuses out of this trial. Require
fresh confirmation for any strength claim and check all changed tactics
before considering publication.

## Direct captures

The search-wide trial solved five extra depth-one cases. At depth
four it gained five and lost three. At depth eight its decisions on
the bank matched 367. It also dropped 01zXC at 10,000 nodes. Keep the
trial offline. Test an exact lookup immediately after a legal root
capture into one of the solved endings. Leave deeper transitions
alone and preserve searches that start in the solved ending. On
the same book use offsets 120–135 at 12,000 nodes against build 367
and 136–143 against full Stockfish 19 at 150 ms per move. Repeat
the tactical and browser tests and label the direct capture scores
with offline Syzygy. Check any new failures before promotion.

## Deeper check

After 39 of 64 internal pairs the isolated defense trial led by 37
wins to 21 with 20 draws. At 10,000 nodes it gained eight tactics
and lost eleven. Freeze the binaries, compare the same two on 64
new pairs at 24,000 nodes per move and check 20,000-node tactics.
Generate a separate book, seed 845411, excluding the entire 144-pair
development book and all sets previously excluded. Use offsets 0–63
for this comparison and 64–67 for a four-pair match of the direct
capture release against the same full Stockfish 19 at 350 ms per
move. Use CPU 5 for the clocked match with both colors. Keep all
results separate from the earlier samples. This is development only.

## Two captures of the same piece

The two choices in the b5 knight example suggest an independent
mechanism check. Enumerate every legal position with a White pawn
on files a–d and ranks 2–6, both kings and one Black knight, bishop
or rook which both White's king and pawn can legally capture. Skip
positions where a promotion is immediately available. Require that
offline WDL identifies one capture as the only winning move among all
legal moves. Check move choice at depths 1 and 4 for both 367 and
the frozen release. Record any misses. These cases can overlap prior
research and are excluded from the count of unique tactical puzzles.
