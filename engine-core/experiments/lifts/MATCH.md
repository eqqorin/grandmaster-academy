# Rook coordination development match

Use **combined** from the [preregistered screen](https://github.com/eqqorin/grandmaster-academy/commit/ab5e7b0607930e9b1807bd4bf4cdff6f6a4e068e). It solved 1151 and 1169 ordinary benchmarks at the two budgets. It passed the queen sacrifice test. No rating or release decision. Keep the public engine and site unchanged.

## Inputs

* Default Crownforge 4ed259452b55288432799ee854fbba0f6cc66af44b875fb1e52fccb955cab4a8
* Selected variant aa34b196866f36ee7e0155b8b0683ecbb0083474ab07a85cc2cdf9cd99ae5d96
* Native Stockfish 19 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd
* Continuation development book 1e0b323f8f8a4588add99f9e5097b34052fb57ea7e3996d467d34a4ef92a52e0
* [Input manifest](screen.json) 214ba15ededd6cce7c93b36c581521ba44960eb663528537fe4f62853243902f
* [Verification](check.json) 4bdb8ae1571e0054cd01f733c87e8535f5406a9cc0eafc999a3090dc9407a9a1

## Schedule

Confirm offsets 0–167 have been used. Play the next 32 synthetic openings with both colors, logging every result and preserving PGNs and SHA-256 digests. End only on actual board outcomes or rule draws. No time forfeits, resignations, adjudication or early stopping. Replay all games independently. The next available offset after these experiments is 200.

* Offsets 168–175 against the native reference, eight pairs, both sides at 150 ms per move using a single thread on logical CPU 6 with one game at a time. Maximum skill 20, UCI_LimitStrength false, full nn-1a298aa575a0.nnue, no pondering.
* Offsets 176–199 against default, 24 pairs at 12,000 nodes per move for each engine. Run two concurrent games on logical CPUs 0 and 1.
