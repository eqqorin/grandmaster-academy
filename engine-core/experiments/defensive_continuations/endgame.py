"""Recheck the biggest late swing from the drawn line with forced candidate moves."""
import json
from pathlib import Path
import sys

import chess.engine
from conversion import drawn
from probe import HERE, STOCKFISH, configure, digest

if __name__ == '__main__':
    path = Path(sys.argv[1]).resolve()
    if digest(path) != STOCKFISH:
        raise ValueError('Unexpected engine')
    b = drawn().board()
    for move in list(drawn().mainline_moves())[:94]:
        b.push(move)
    rows = []
    with chess.engine.SimpleEngine.popen_uci(str(path), timeout=120) as sf:
        configure(sf, True)
        for san in ['Bd4', 'Be3']:
            forced = b.parse_san(san)
            info = sf.analyse(b, chess.engine.Limit(nodes=2_000_000), game=object(), root_moves=[forced])
            if info['pv'][0] != forced:
                raise ValueError('Unexpected move')
            score = info['score'].relative
            rows.append(dict(move=san, cp=score.score(), mate=score.mate(), nodes=info['nodes'],
                             depth=info['depth'], pv=b.variation_san(info['pv'][:14])))
    print(json.dumps(dict(sha256=STOCKFISH, fen=b.fen(), forced=rows), indent=2))
