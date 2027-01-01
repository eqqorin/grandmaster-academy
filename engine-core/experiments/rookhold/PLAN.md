# Rook and pawn endings

Use research parent dfea215852fcecfc1aeaeb323531f5e1977a556b including release 368 as control.
No change to the site, network, book or production search. Historical
8-million-node miss 1...Rf8 motivates an original draw recognizer.
The goal is to distinguish trades into draws from actual winning advantages.

* Enumerate Black to play with king and knight, bishop or rook against king
  and two White pawns. One pawn on a7–d7 and one on a different file on ranks
  2–4. No checks, three or more legal replies. Exactly one win or only one
  draw when all other moves lose. Require independent legal masks, outcome
  rechecks and reproducible receipts. Record the two earlier emergency
  policies on every exercise. Distinct puzzle credit only once per diagram.
* Solve four-piece rook vs pawn positions by retrograde analysis from
  Crownforge rules and KPK only. No external labels in the engine. Reject
  false draw flags by exhaustive external validation. Change static evaluation
  alone for these draws. Retain failed trials. Test the two earlier tactical
  misses and round 193, then all new stratified sample keys at 12k nodes
  per build, cold. Retain regressions. No Elo inference from diagnostics.
* Generate 64 fresh 16-ply openings using escapes/future.py with seed
  7440281 and both screening stages. Exclude prior books and the separate
  initiative trial through 6d6f4cad. Freeze the specific build and pair
  schedule before any games. Complete both colors with identical resources.
  The full-strength native reference is an offline opponent only. Save
  all PGNs, replay and verify wins separately. This is development work.
