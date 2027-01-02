# Paired development match after the repetition screen

The isolated threefold search recognizes a mate incorrectly scored as a draw by the older shortcut. Its [ordinary benchmark](analysis.json) lost three answers at 10,000 nodes and gained two at 20,000. Run a paired development test of this single change. No other search, network or evaluation edits. This sample cannot establish superior strength. No release decision.

## Frozen inputs

* Default native Crownforge 4ed259452b55288432799ee854fbba0f6cc66af44b875fb1e52fccb955cab4a8
* Experimental native Crownforge ba6c5d220168136937691e673117c41623b50d8ff065e63256e47709b94e00c6
* Native full Stockfish 19 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd
* Continuation development book 1e0b323f8f8a4588add99f9e5097b34052fb57ea7e3996d467d34a4ef92a52e0
* [Search patch](search.patch) 6beb5ff06aa4236492d6401a0b96e852bec9227ce97ebf88817b1831124ac9df
* [Repetition test](repeats.rs) 80b9081060de0ecebe5dc7cd256189630eac5ce8bd2476135a8497bb92f1eebf
* [Control and trial results](analysis.json) 8da0407cf43e4338ce0620210101bf26e2783e9c51f9da8e8e4e407b9880c7fa
* [Native and browser checks](screen.json) 7f9602fa98eb1d15d0d109c27c0625c7abe6312c094399c102ee347c396969b0

## Schedule

Use the next fresh, zero-based positions from the same player-free book. Verify prior use through offset 71. Play both colors on every opening, count every game, retain logs and PGNs, verify all terminal positions and replay independently. No rerolling, resignations, time adjudication or early stopping. No duplicate work on a partially played schedule.

1. Offsets 72–79 against the full reference. Eight pairs, 16 games at 150 milliseconds per move for both engines pinned to logical CPU 6, one game at a time. One thread each, official full network nn-1a298aa575a0.nnue, skill 20, no strength limit and no pondering.
2. Offsets 80–103 against the unchanged default. Twenty-four pairs, 48 games at 12,000 nodes per move for both engines, two concurrent jobs on logical CPUs 0 and 1.

Preserve the draft and the live website. Offsets 104 onward remain available following this schedule.
