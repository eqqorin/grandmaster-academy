"""Re-score every distinct proposed defense with one common forced-move budget."""
import argparse
import json
from pathlib import Path

import chess
import chess.engine

from defensive_decisions import analyze
from gauntlet import configure, digest


def collect_choices(case, reports, limits):
    board = chess.Board(case["fen"])
    if not board.is_valid() or board.is_game_over():
        raise ValueError("Invalid decision")
    plays = []
    for row in reports:
        if (row["fen"], row["round"], row["original"], row["reference"]) != (
                case["fen"], case["round"], case["move"], case["suggestion"]):
            raise ValueError("Decision order or identity differs")
        if [r["limit"] for r in row["retries"]] != limits:
            raise ValueError("Different retry budgets")
        plays.append([r["play"] for r in row["retries"]])
    names = {name for line in plays for name in line} | {case["move"], case["suggestion"]}
    moves = {board.parse_san(name) for name in names}
    if {board.san(m) for m in moves} != names or not moves.issubset(set(board.legal_moves)):
        raise ValueError("Expected canonical legal SAN")
    return board, plays, moves


def review(teacher, cases, reports, nodes):
    limits = [16000, 120000, 480000]
    hashes = [r["sha256"] for r in reports]
    sha = digest(teacher)
    if len(reports) < 2 or len(set(hashes + [sha])) != len(hashes) + 1:
        raise ValueError("Different candidate binaries required")
    count = len(cases["decisions"])
    if not count or any(len(r["observations"]) != count for r in reports):
        raise ValueError("Incomplete decision set")
    if nodes < 1 or sha != cases["sha256"]:
        raise ValueError("Unexpected reference or budget")
    results = []
    with chess.engine.SimpleEngine.popen_uci(str(teacher.resolve()), timeout=90) as reference:
        if configure(reference, True) != cases["reference"]:
            raise ValueError("Unexpected reference settings")
        for i, case in enumerate(cases["decisions"]):
            board, plays, moves = collect_choices(case, [r["observations"][i] for r in reports], limits)
            _, pv = analyze(reference, board, nodes)
            moves.add(pv[0])
            scores = {board.san(m): analyze(reference, board, nodes, m)[0]
                      for m in sorted(moves, key=chess.Move.uci)}
            best = max(scores.values())
            losses = [[best - scores[name] for name in line] for line in plays]
            results.append(dict(round=case["round"], fen=case["fen"], played=case["move"],
                                reference=board.san(pv[0]), forced_cp=scores, plays=plays,
                                shortfall_cp=losses))
    totals = []
    for j in range(len(hashes)):
        series = list(zip(*(r["shortfall_cp"][j] for r in results)))
        totals.append(dict(total_cp=[sum(xs) for xs in series],
                           at_least_100cp=[sum(x >= 100 for x in xs) for xs in series]))
    return dict(teacher=sha, sources=cases["sources"], nodes=nodes, limits=limits,
                candidates=hashes, count=count, totals=totals, positions=results)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--teacher", required=True, type=Path)
    p.add_argument("--cases", required=True, type=Path)
    p.add_argument("--nodes", type=int, default=400000)
    p.add_argument("retries", type=Path, nargs="+")
    args = p.parse_args()
    print(json.dumps(review(args.teacher, json.loads(args.cases.read_text()),
                            [json.loads(path.read_text()) for path in args.retries], args.nodes), indent=2))
