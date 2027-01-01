# First iteration and emergency move experiment

Use the [sliding attack build](../rookrace/lanes/README.md) as parent.
The last two timed matches each had a move with no search in the first
game. In the latest one an unrestricted deep search played 19.h4 and
the emergency response was 19.f3. The 15 recorded stalls are diagnostic
positions. Do not train or hard-code the moves from those positions.

## Changes

1. Tag private transposition entries by generation in the unused high
   byte. Clear slots only when the counter would wrap. Old entries
   must miss and must never exclude a shallower new entry. Keep the
   shared WebAssembly table protocol intact. Capture dispatch, board,
   table, remaining setup, first completed depth and total search time.
   Preserve the original clock and interruption semantics. Never count
   an unsearched response as a search.
2. Independently test a replacement for move-generator order in the
   emergency selector. Break ties in the current material, check,
   escape and capture priority with the ordinary positional evaluation
   after the candidate move. Do not change a completed search.
3. Test on fresh doubled white pawns with Black to move. The lower pawn
   occupies ranks two through six and the higher pawn at most rank seven.
   Enumerate both kings and a black knight, bishop or rook. Exclude check,
   overlaps, fewer than three legal options and conditional outcomes.
   Accept only a unique win or only a draw with all other moves losing.
   Compare the legal move and outcome masks using separate generators
   and verify a stratified sample with Python. Keep positions with
   different square placements distinct. Do not count any probe, search
   node, repeated test, or opening as a new puzzle.
4. Score both emergency selectors on the entire new set. Keep the tie
   change only if it increases the total correct, with no net loss in
   either the only-win or only-draw group. Otherwise retain the original
   policy and report the losses. Check each selector against actual
   native emergency outputs on the sample. Check all 15 historical
   positions using complete move histories.

## Validation and games

Run Rust tests including generation rollover, both perft suites and
an already expired deadline. Require Clippy with warnings denied,
browser parity and fixed-node equality with the parent. For native
timing use the 15 recorded stalls in 8 paired rounds with alternating
build order. Reset each game at the start of each round. Request
12,000 nodes with the same single CPU, preserving moves, lines, depths,
node counts and scores. Compare subsequent median table setup time
and report total latency. The first position includes first allocation.
Require a lower subsequent median table cost to keep tagging.

Freeze the resulting candidate and exact hashes before playing.
Use fresh [openings](../rookrace/development.pgn) at offsets 12–23
versus full native Stockfish 19. One game at a time, one search thread
per engine on CPU 6 and identical 150 ms requested per move. Play all
12 color-reversed pairs, even on a win or a reliability failure. No
other local experiments during that timed series. Store every move and
timing record, replay with both independent libraries and flag any zero
depth or node count as a failure. This is a development screen. No
rating decision, deployment or superiority claim.
