# Calibrating the positions at the end of forcing lines

Pre-fit plan. This is a development experiment on the frozen firstpass native build.
Use only internal synthetic games, existing quietpairs labels and the next unused
development openings. No website or production weights change. No new puzzle credit.

## Sample and exclusions

Reuse the fixed train, validation and test opening groups of quietpairs. Replay both
children of each decision with firstpass depth-zero full-window search (100,000 node
safety limit per child). Record the actual principal variation and its endpoint.
Check every move independently with python-chess and verify the endpoint.
Reject pairs if either teacher score is missing or exceeds 800 cp in magnitude,
either line is incomplete, terminal, repeats, ends in check, or its signed static
leaf value fails to reproduce the root score. Keep active captures and evasions.
Blacklist decisions whose opening group at ply eight or canonical board placement
(root, child or endpoint) intersects the next 32 opening groups or their ply-16
placements respectively. Also exclude any decision containing a placement
in more than one split, pooling all three roles. Use the conservative quietpairs
mirror/color key. Same-split repeated endpoints retain decision frequency.
Publish counts. This reused test set measures generalization within an existing
development corpus and is not an independent confirmation.

## Model and lock

Hold the search path fixed during fitting. Target each teacher score minus 15 cp
from the child side, as before. Project signed leaf features through the number
of moves and the 24-part phase interpolation. Keep the parent search-only offsets.
Adjust only terms from PASSED to DANGER inclusive. Freeze material and all
piece-square tables. Minimize a sum of Huber losses (transition 80 cp) on both
child errors plus twice the loss on their difference, with a ridge penalty on
weight changes. Six iteratively reweighted least squares steps from zero for
each ridge strength 64, 512 and 4096. Test gains 0.5 and 1, round changes to
nearest even on half ties. Cap changes at 2 cp for mobility, ring attacks and
danger, 8 cp elsewhere. Keep zero weights fixed and forbid sign reversals.
Rank by exact integer frozen-line validation loss, ties favoring smaller gain,
then larger ridge. Lock the best candidate before testing. Report unchanged
baseline alongside. Even if the candidate regresses, finish both match sets.

## Verification and games

Check the candidate's exact static leaf predictions in native Rust. Rerun both
children with unfrozen lines. Report mean loss, absolute errors and agreement
for decisions separated by at least 30 teacher cp, treating ties as half.
Compute descriptive paired 95% intervals on test loss and agreement changes
by resampling opening groups 10,000 times (seed 93217). No retuning.
Verify Rust tests, Clippy and native/WASM parity before matches.

Use rook-race development openings in file order, zero-based. Offsets 120–131
play both colors against native Stockfish 19 with its full network, skill 20,
strength limit and pondering off. One pinned CPU, one thread each, 150 ms per
move each, no concurrent match. Offsets 132–151 play both colors against
firstpass at 24,000 nodes per move, two workers. Preserve logs, replay every
game, count interruptions separately, retain complete pairs and archive failures.
These short games are exploratory. One win would merit replay, not a superiority
claim. Torch requires a separately authorized offline build.
