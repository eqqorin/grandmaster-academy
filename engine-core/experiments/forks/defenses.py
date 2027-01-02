"""Rescore new decisions at the same budget as the previous 25 defensive cases."""
from argparse import ArgumentParser
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess
import chess.engine

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from gauntlet import configure, digest
from defensive_decisions import analyze


def score(teacher, control, candidates):
    reference = digest(teacher)
    engines = [digest(path) for path in [control, *candidates]]
    if len(set(engines + [reference])) != 4:
        raise ValueError("Three distinct builds and one independent reference required")
    cases = []
    files = {}
    new_searches = 0
    with ExitStack() as stack:
        def launch(path):
            return stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(path.resolve()), timeout=120))
        ref = launch(teacher)
        settings = configure(ref, True)
        builds = [launch(path) for path in candidates]
        for e in builds:
            configure(e)
        for study in ("correct", "dual", "mono"):
            file = ROOT / "experiments" / "perspectives" / ("review-" + study + ".json")
            prev = json.loads(file.read_text())
            files[file.name] = digest(file)
            if (prev["teacher"] != reference or prev["candidates"][0] != engines[0]
                    or prev["limits"][1] != 120000 or prev["nodes"] != 400000):
                raise ValueError("Incompatible earlier review")
            for row in prev["positions"]:
                board = chess.Board(row["fen"])
                scores = dict(row["forced_cp"])
                # Reuse the identical previously recorded control search and
                # independent forced scores. Add only unseen candidate moves.
                plays = [row["plays"][0][1]]
                for e in builds:
                    info = e.analyse(board, chess.engine.Limit(nodes=120000), game=object())
                    m = info["pv"][0]
                    if not board.is_legal(m) or info["nodes"] > 120000:
                        raise ValueError("Invalid candidate result")
                    san = board.san(m)
                    if san not in scores:
                        scores[san] = analyze(ref, board, 400000, m)[0]
                        new_searches += 1
                    plays.append(san)
                losses = [max(scores.values()) - scores[m] for m in plays]
                cases.append(dict(study=study, round=row["round"], fen=row["fen"], plays=plays,
                                  forced_cp=scores, shortfall_cp=losses))
    if len(cases) != 25 or len({case["fen"] for case in cases}) != len(cases):
        raise ValueError("Expected 25 distinct cases")
    series = list(zip(*(case["shortfall_cp"] for case in cases)))
    return dict(teacher=reference, settings=settings, candidates=engines, sources=files,
                nodes=120000, review_nodes=400000, new_forced_searches=new_searches,
                total_cp=list(map(sum, series)), at_least_100cp=[sum(v >= 100 for v in x) for x in series],
                positions=cases)


if __name__ == "__main__":
    p = ArgumentParser(description=__doc__)
    p.add_argument("--teacher", type=Path, required=True)
    p.add_argument("control", type=Path)
    p.add_argument("trial", type=Path, nargs=2)
    args = p.parse_args()
    print(json.dumps(score(args.teacher, args.control, args.trial), indent=2))
