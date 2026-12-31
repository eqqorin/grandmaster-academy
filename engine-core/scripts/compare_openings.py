"""Compare first decisions on every designated opening, including tied choices."""
from argparse import ArgumentParser
from contextlib import ExitStack
import json
from pathlib import Path

import chess
import chess.engine

from defensive_decisions import analyze
from gauntlet import configure, digest, suite


def compare(teacher, candidates, book, offset, count, nodes, review_nodes):
    if offset < 0 or min(count, nodes, review_nodes) <= 0 or len(candidates) < 2:
        raise ValueError("Expected positive budgets and at least two candidates")
    hashes = [digest(binary) for binary in candidates]
    reference_hash = digest(teacher)
    if len(set(hashes + [reference_hash])) != len(hashes) + 1:
        raise ValueError("Expected distinct binaries")
    starts = suite(offset, count, book)
    results = []
    totals = [0] * len(hashes)
    with ExitStack() as stack:
        def launch(path):
            return stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(path.resolve()), timeout=90))
        reference = launch(teacher)
        settings = configure(reference, True)
        engines = [launch(path) for path in candidates]
        for engine in engines:
            configure(engine)
        for index, b in starts:
            moves = []
            for e in engines:
                info = e.analyse(b, chess.engine.Limit(nodes=nodes), game=object())
                if info["nodes"] > nodes or info["pv"][0] not in b.legal_moves:
                    raise ValueError("Unexpected search result")
                moves.append(info["pv"][0])
            # Use an independent search for the unrestricted choice. Then
            # force each distinct choice, including the reference move, once.
            # The best of those forced scores is a common local benchmark.
            _, pv = analyze(reference, b, review_nodes)
            scores = {}
            for move in sorted(set([*moves, pv[0]]), key=chess.Move.uci):
                score, _ = analyze(reference, b, review_nodes, move)
                scores[b.san(move)] = score
            plays = list(map(b.san, moves))
            losses = [max(scores.values()) - scores[m] for m in plays]
            for j, loss in enumerate(losses):
                totals[j] += loss
            results.append(dict(index=index, fen=b.fen(), plays=plays, reference=b.san(pv[0]),
                                forced_cp=scores, shortfall_cp=losses))
    return dict(book=digest(book), offset=offset, count=count, nodes=nodes, review_nodes=review_nodes,
                candidates=hashes, teacher=reference_hash, settings=settings,
                different=sum(len(set(r["plays"])) > 1 for r in results),
                total_cp=totals, positions=results)


if __name__ == "__main__":
    p = ArgumentParser(description=__doc__)
    p.add_argument("candidate", type=Path, nargs="+")
    p.add_argument("--teacher", type=Path, required=True)
    p.add_argument("--book", type=Path, required=True)
    p.add_argument("--offset", type=int, required=True)
    p.add_argument("--count", type=int, required=True)
    p.add_argument("--nodes", type=int, default=120000)
    p.add_argument("--review-nodes", type=int, default=200000)
    args = p.parse_args()
    print(json.dumps(compare(args.teacher, args.candidate, args.book, args.offset, args.count,
                             args.nodes, args.review_nodes), indent=2))
