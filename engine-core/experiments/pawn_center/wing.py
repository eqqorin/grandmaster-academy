"""Diagnose the largest miss of the initial opening comparison."""
import json
from pathlib import Path
import sys

import chess.engine
from positions import HERE,board
from targets import STOCKFISH, digest, analyze, configure


if __name__ == '__main__':
    ref = Path(sys.argv[1])
    if digest(ref) != STOCKFISH:
        raise ValueError('Unexpected reference')
    b = board(json.loads((HERE/'positions.json').read_text())[14])
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=120) as e:
        settings = configure(e,True)
        r = e.analyse(b,chess.engine.Limit(nodes=600000),game=object(),multipv=6)
        best = [dict(move=b.san(a['pv'][0]),cp=a['score'].relative.score(mate_score=5000),
                     pv=b.variation_san(a['pv'][:10])) for a in r]
        forced = {}
        for san in dict.fromkeys(['e6','Na6',*sys.argv[2:]]):
            cp,pv = analyze(e,b,500000,b.parse_san(san))
            forced[san] = dict(cp=cp,pv=b.variation_san(pv[:12]))
    print(json.dumps(dict(sha256=STOCKFISH,settings=settings,index=14,fen=b.fen(),
                          multipv_nodes=600000,forced_nodes=500000,best=best,forced=forced),indent=2))
