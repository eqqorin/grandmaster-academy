# Keep more depth near the principal variation

The earlier [root-only trial](../firstpass/window/README.md) did not
recover either missed idea. Test a different hypothesis. The main
line may discard an opponent's quiet response too early even when
the root itself gets a full-depth retry.

Use the integrated control without capture history. Change only
eligible quiet moves at plies one through four below the root.
If the node has a wide window, depth is at least five and the
move is among legal moves four to twelve, reduce by one ply less.
Keep at least one ply of reduction when a reduction would apply.
Exclude null branches, mate windows and moves with negative
history. Leave the root, cut nodes, captures and retry rules alone.

Check boundary conditions in Rust, run strict Clippy and native
to WASM parity. Compare all 1,279 regular problems at 10,000
and 60,000 nodes with the archived control. Record both gained
and lost first moves. These tests add no new unique puzzles.

Use the earlier [708-turn scan](../lantern/chances.json) to test
the five already identified drops in reference score. Take the
first turn per game rated at least −75 cp followed by a fall of
at least 100 cp at Crownforge's next turn. Check the move itself
with restricted searches since a two-turn change also includes
the opponent's reply. Include all five positions, even when a
deeper reference contradicts the initial screen.

At each position, run fresh searches with the control, capture
history and interior reduction trial at the original recorded
node count and 600,000 nodes. Use all moves since the standard
start. Evaluate the actual move, earlier 20,000-node suggestion,
new unrestricted reference suggestion and all distinct new moves
with 1.2 million nodes each. Use 2.4 million for the unrestricted
reference. Repeat the restricted comparisons at 2.4 million when
either new build differs from the control at either budget.
Retain all results including reversals and failures.

These positions were selected after the previous match. They are
diagnostics, ineligible for independent confirmation. This change
will not be used in the capture-history games.
