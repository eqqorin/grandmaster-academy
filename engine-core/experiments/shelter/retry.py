"""Run one new build on every flagged choice from the paired opening review."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine
from review import decisions, digest, source, configure, search


def retry(screen, engine):
    results = json.loads(screen.read_text())
    inputs = json.loads((source/"matches.json").read_text())["approach-external"]
    if results["inputs"][:4] != [inputs["pgn_sha256"],inputs["log_sha256"],*inputs["hashes"]]:
        raise ValueError("Game mismatch")
    flags = []
    with chess.engine.SimpleEngine.popen_uci(str(engine.resolve()),timeout=90) as test:
        configure(test)
        for item,(rnd,color,positions) in zip(results["games"],decisions(),strict=True):
            if (rnd,color) != (item["round"],item["color"]) or len(positions)!=len(item["screen"]):
                raise ValueError("Order")
            case = item["review"]
            if not case:
                continue
            (board,played,(nodes,depth)), = (r for r in positions if r[0].ply()+1 == case["ply"])
            if played != case["restricted"][0]["choice"] or board.fen()!=case["fen"]:
                raise ValueError("Move mismatch")
            retry = [search(test,board,nodes*f) for f in (1,4,16)]
            flags.append(dict(round=rnd, color=color, ply=case["ply"], played=played,
                              alternative=case["restricted"][1]["choice"], gap=case["gap"],
                              original=[r["choice"] for r in case["trial"]],
                              control=case["default"]["choice"], shelter=retry))
    return dict(inputs=[digest(screen),digest(engine)],flags=flags)


if __name__ == "__main__":
    print(json.dumps(retry(*map(Path,sys.argv[1:])),indent=2))
