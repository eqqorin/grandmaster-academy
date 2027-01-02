"""Revisit the largest shared error at 480k nodes from the dual-view match."""
from argparse import ArgumentParser
import json
from pathlib import Path
import sys

import chess
import chess.engine

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
from gauntlet import configure, digest


def search(engine, b, nodes, move=None, *, reference=False):
    roots = [b.parse_san(move)] if move else None
    info = engine.analyse(b, chess.engine.Limit(nodes=nodes), root_moves=roots, game=object())
    pv = info["pv"]
    # The reference checks its stop flag periodically. Report its actual
    # count even if it overshoots slightly. Crownforge must obey its hard cap.
    cap = nodes + (nodes // 100 if reference else 0)
    if not pv or (move and b.san(pv[0]) != move) or not 0 < info["nodes"] <= cap:
        raise ValueError("Search result inconsistent with request")
    return dict(limit=nodes, nodes=info["nodes"], depth=info["depth"], play=b.san(pv[0]),
                cp=info["score"].relative.score(), mate=info["score"].relative.mate(),
                line=b.variation_san(pv[:12]))


def analyze(teacher, candidates):
    data = json.loads(Path(__file__).with_name("review-dual.json").read_text())
    case = max(data["positions"], key=lambda r: min(row[-1] for row in r["shortfall_cp"]))
    if case["round"] != "82" or case["played"] != "Qh5":
        raise ValueError("Unexpected case")
    b = chess.Board(case["fen"])
    results = []
    for path in candidates:
        with chess.engine.SimpleEngine.popen_uci(str(path.resolve()), timeout=240) as engine:
            configure(engine)
            results.append(dict(sha256=digest(path),
                                searches=[search(engine, b, n) for n in (2000000, 8000000)]))
    names = set(case["forced_cp"]) | {r["play"] for group in results for r in group["searches"]}
    with chess.engine.SimpleEngine.popen_uci(str(teacher.resolve()), timeout=240) as ref:
        settings = configure(ref, True)
        best = search(ref, b, 1000000, reference=True)
        names.add(best["play"])
        forced = [search(ref, b, 1000000, m, reference=True) for m in sorted(names)]
    return dict(fen=case["fen"], results=results, teacher=digest(teacher), settings=settings,
                unrestricted=best, forced=forced)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--teacher", type=Path, required=True)
    parser.add_argument("candidate", type=Path, nargs=3, metavar="UCI")
    args = parser.parse_args()
    print(json.dumps(analyze(args.teacher, args.candidate), indent=2))
