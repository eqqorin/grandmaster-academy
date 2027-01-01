"""Track the bishop trap from both sides, using the recorded Caro-Kann history."""
import json
from pathlib import Path
import sys

import chess.engine
from targets import HERE, digest, result
from positions import board

if __name__ == '__main__':
    path = Path(sys.argv[1])
    start = board(json.loads((HERE/'positions.json').read_text())[14])
    rows = []
    with chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=90) as e:
        for token in [None,'e6','g4','Be4']:
            if token:
                start.push_san(token)
            row = dict(fen=start.fen(),moves=' '.join(m.uci() for m in start.move_stack),
                       budgets={str(n): result(e,start,n) for n in [10000,20000,50000,100000]})
            print([c['san'] for c in row['budgets'].values()])
            rows.append(row)
    (HERE/(sys.argv[2]+'.json')).write_text(json.dumps(dict(sha256=digest(path),rows=rows),indent=2)+'\n')
