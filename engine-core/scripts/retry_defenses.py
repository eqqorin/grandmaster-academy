"""Replay diagnosed losses at fixed node budgets with an independent reference."""
from argparse import ArgumentParser
import json
from pathlib import Path

import chess
import chess.engine

from defensive_decisions import analyze
from gauntlet import configure, digest


def retry(teacher, candidate, cases):
    if cases["sha256"] != digest(teacher) or not cases["decisions"]:
        raise ValueError("Expected the same reference and at least one decision")
    rows = []
    with (chess.engine.SimpleEngine.popen_uci(str(teacher.resolve()), timeout=60) as reference,
          chess.engine.SimpleEngine.popen_uci(str(candidate.resolve()), timeout=60) as engine):
        if configure(reference, True) != cases["reference"]:
            raise ValueError("Unexpected teacher options")
        configure(engine)
        for case in cases["decisions"]:
            b = chess.Board(case["fen"])
            scores = {case["move"]: case["played_cp"], case["suggestion"]: case["best_cp"]}
            records = []
            for limit in (16000, 120000, 480000):
                reply = engine.analyse(b, chess.engine.Limit(nodes=limit), game=object())
                move = reply["pv"][0]
                name = b.san(move)
                if name not in scores:
                    scores[name] = analyze(reference, b, 110000, move)[0]
                records.append(dict(limit=limit, depth=reply["depth"], play=name,
                                    estimate=reply["score"].relative.score(mate_score=5000),
                                    loss=max(0, case["best_cp"] - scores[name]),
                                    line=b.variation_san(reply["pv"][:6])))
            rows.append(dict(fen=case["fen"], round=case["round"], original=case["move"],
                             reference=case["suggestion"], retries=records))
    return dict(sha256=digest(candidate), observations=rows)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    for name in ("teacher", "candidate", "cases"):
        parser.add_argument("--" + name, type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(retry(args.teacher, args.candidate, json.loads(args.cases.read_text())), indent=2))
