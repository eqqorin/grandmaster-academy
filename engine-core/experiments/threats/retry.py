"""Compare both engines around the one puzzle where answer agreement differed."""
import json
from pathlib import Path
import sys

import chess
import chess.engine

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
from gauntlet import configure

case, = json.loads(Path(__file__).with_name("ordinary.json").read_text())["changes"]
b = chess.Board(case["fen"])
trials = []
for name, path in zip(("clean", "protected"), sys.argv[1:], strict=True):
    with chess.engine.SimpleEngine.popen_uci(str(Path(path).resolve())) as engine:
        configure(engine)
        for nodes in (9744, 10000, 10256, 20000):
            info = engine.analyse(b, chess.engine.Limit(nodes=nodes), game=object())
            trials.append(dict(arm=name, nodes=nodes, used=info["nodes"], depth=info["depth"],
                               cp=info["score"].relative.score(), pv=b.variation_san(info["pv"])))
print(json.dumps(dict(id=case["id"], fen=case["fen"], trials=trials), indent=2))
