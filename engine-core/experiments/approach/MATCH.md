# King approach development match

Test the reply-only guard on the default engine. The isolated change found a better defense on the motivating position but also shortened resistance in the lower-budget round 78 test. The ordinary [screen](check.json) recorded no gains or losses at either budget. All 61 original tests passed. Browser parity matched. This is a small development test, with no statistical strength or release decision.

## Fixed inputs

* Default Crownforge 4ed259452b55288432799ee854fbba0f6cc66af44b875fb1e52fccb955cab4a8
* Native reply trial ff4c7c78532e4f070992d3504988f6493a05e43ca86417e49244a9dc55bc10a8
* Stockfish 19 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd
* Continuation development book 1e0b323f8f8a4588add99f9e5097b34052fb57ea7e3996d467d34a4ef92a52e0
* [check.json](check.json) f027a9e20e28a2b42718c15334bb35893e59e505380a6899a17ac58e23304a5c
* [prepare.py](prepare.py) 9e445a70c7627f9e13a7c46094d1ea3a3f241e9df556774b06db1209e7095acd
* [screen.json](screen.json) 3a2217e54e4576464a7b0b34bf567d40927f84ad197de825f74f4e5d66abe526
* [sources.json](sources.json) 243ac2fc4dc8f50f275f20fb540e1971eb188b247d14e80b7c89053a80970f2d
* [reply-10000.json](reply-10000.json) 5913037a49f326526f582815f78dd86de3e27262f9da70c016d92b29a314567a
* [reply-20000.json](reply-20000.json) c88408146e8f8fc2d5c83f2cbf37bb3ae5f5f8f1f31b7eebb1968f999abc2d71

## Full schedule

Verify that offsets 0–103 are occupied. Use the next 32 synthetic openings and their recorded moves exactly once per color. Complete both games from every opening. No duplicate starts, time forfeits, resignations, adjudications or early stopping. Record hashes, PGNs and per-turn measurements and audit each result independently.

* 104–111 against native Stockfish 19, eight pairs. One game at a time on logical CPU 6, 150 milliseconds per move for both engines, one thread each. Maximum skill, UCI_LimitStrength false, pondering off, full official network nn-1a298aa575a0.nnue.
* 112–135 against default, 24 pairs. Two jobs on logical CPUs 0 and 1 at 12,000 nodes per move for both engines.

Do not change the default build or live website. The next unused offset after this test is 136.
