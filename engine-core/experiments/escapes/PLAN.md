# Defending a threatened piece

## Question

In the [previous comparison](../lifts/gaps.json) the combined trial chose 9.Bb5+ in round 101, leaving the other bishop on f4 attacked by a knight. Searching without root reductions still failed to choose 9.Bc1. In round 43, 10.Nd5 allowed 10…Nxd5 11.cxd5 Nb4, attacking the queen. The two examples were selected for their failures. They cannot serve as independent strength tests.

Check the first divergence in all 192 archived pairs. Compare when the engines save a threatened piece. The same native reference evaluated the two played choices at 32,000 nodes in [the previous study](../lifts/branches.json). Keep first-move evidence separate from subsequent play.

## Exact synthetic screen

Black moves first with a king and one knight, bishop or rook under attack by a white pawn or king. White has a king and two pawns on different files at ranks two through six, at least one on rank four or below. No initial checks, castling or en passant. A board has at least three legal choices and a sole winning move or a sole drawing move with every other move losing. Reject conditional WDL values. Do not require that the threatened unit actually moves. A king move or a counterattack might work better. Count each valid placement once, including distinct reflections. Earlier five-man pawn studies used higher ranks and White to move.

Use the local Syzygy tables, Fathom and an independent move list from Crownforge to recheck all accepted diagrams and all successors. Also check a sample in python-chess with its separate table decoder. Select the smallest 128 SHA-256 digests of ASCII `escape-01` followed by the ten record bytes for each piece, result and key type (king, capturing unit, quiet unit), or the entire stratum if smaller. Test these positions without access to the tables at 4,000 and 20,000 nodes per move. Report the raw counts, the number of gains and losses, and cases where moving the unit fails. Related placements and the oversampling of rare strata rule out a rating estimate from these exercises.

## Engine study

Use the [combined rook trial](../lifts/README.md) as parent. Keep late move reductions enabled. An at-risk unit is a knight, bishop, rook or queen attacked by a cheaper piece or attacked and undefended. Treat minor pieces as the same class. Attack masks are geometric indicators and may include pinned attackers.

* **Order** recognizes a quiet move of a threatened unit to a square outside enemy attacks. Search these escapes before killers and exempt them from quiet pruning and reductions. Keep the hash move and tactical moves ahead of them.
* **Value** scores threats using the existing mobility masks and rewards pressure against multiple simultaneous targets. Do not change move ordering.
* **Both** combines the two changes.

No position-specific exceptions, opening identifiers, external engine calls or table access in the playing code. Check the two original positions at 150,000 and 600,000 nodes and 2.4 million, plus 06O8q and 06dkb at 10,000 and 20,000. On the ordinary 1,279 benchmarks use 10,000 and 20,000 nodes. Test all variants against unmodified Crownforge and the parent. The same position at multiple budgets counts once.

Among the three variants prefer the most solved across the two ordinary benchmark budgets, then the most exact exercise keys at 20,000 nodes, then the most at 4,000. Break remaining ties in order, value, both sequence. Show regressions even if all fail a test. This is development selection only. Require the Rust tests, Clippy, native and WebAssembly parity and depth-four perft before pairing. Freeze the match plan with all hashes before play. Use unused openings with both colors and replay every game. Leave the live site and default unchanged.
