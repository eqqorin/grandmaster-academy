# Four-unit model development match

Use only the selected compact model. The near-equal validation weight
is two. Its initial tactical screen returned 1,146 correct at 10,000
nodes against 1,149 for the control. Keep this model offline.

1. Play book offsets 0 through 11 in both colors against full native
   Stockfish 19. Both sides get 150 ms per move, CPU 6 and one thread.
   No pondering, no strength limit, maximum skill 20, default network.
   Play one game at a time and finish all 12 pairs.
2. Play offsets 12 through 31 in both colors against the control,
   24,000 nodes per move each and two concurrent games. Keep all 20 pairs.
3. Use real game endings. Record every game, time anomaly and failed
   search. Replay the archived PGNs twice. Check any win separately.
   The study is exploratory. It cannot establish general superiority
   or satisfy the release gate. No optional stopping.
4. Re-evaluate the first different move per internal pair with 60,000
   and 240,000 reference nodes. Examine any zero-depth turns.
   Reserve offsets 32 through 63 for a different future experiment.

SHA-256

* Compact 4705ddd8258bc88318fdb28cbf9fcaf8070d0681bb4ba324acafab16d7847412
* Control 9cdf2e90306aa3630e4a002538e3ffaa64c524a463c8698ccf668ede7b962ec6
* Reference 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd
* Book 3d42ce74fa0adbe03b2c540fbc47cad4363ba3521554923d288c9478df4c783a
* Earlier record 92151ba043990723b3bb5476338c3da79a141544e571dd5691062b58e74dec6c
* Inputs 2d5bfd7608c51e49909a3930f57eab9b4a12fbe42ff96d366b339a0463d14920
