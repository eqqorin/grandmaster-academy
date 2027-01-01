"""Evaluate both the decision and the replies with fresh reference searches."""
from pathlib import Path
import sys
import json

import chess.engine

HERE = Path(__file__).resolve().parent
CORE = HERE.parents[1]
sys.path.insert(0, str(HERE.parent / 'king_defense'))
from assess import configure, digest, STOCKFISH, result, compare
from targets import analyze


def root():
    source = json.loads((HERE.parent / 'knight_checks/recheck.json').read_text())['records'][1]
    b = chess.Board()
    for token in source['moves'].split():
        b.push_uci(token)
    if b.fen() != source['fen'] or source['original'] != 89792:
        raise ValueError('Source game changed')
    return b


def inspect(path):
    if digest(path) != STOCKFISH:
        raise ValueError('Reference binary changed')
    cases = [(None, ('g5', 'Rc8', 'h6', 'f6', 'f5', 'b5')),
             ('g5', ('Bd2', 'Be3', 'Nxg5', 'Bg3'))]
    rows = []
    with chess.engine.SimpleEngine.popen_uci(str(path), timeout=180) as e:
        settings = configure(e, True)
        for prefix, choices in cases:
            b = root()
            if prefix:
                b.push_san(prefix)
            for n in [300000, 2000000]:
                for san in (None, *choices):
                    r = e.analyse(b, chess.engine.Limit(nodes=n), game=object(),
                                  root_moves=[b.parse_san(san)] if san else None)
                    line = r['pv']
                    if not line or (san and b.san(line[0]) != san):
                        raise ValueError('Wrong forced move')
                    cp = r['score'].relative.score(mate_score=5000)
                    rows.append(dict(after=prefix, fen=b.fen(), requested=n, forced=san,
                                     nodes=r['nodes'], depth=r['depth'], cp=cp,
                                     move=b.san(line[0]), line=b.variation_san(line[:12])))
                    print(prefix, n, san, b.san(line[0]), cp, flush=True)
    return dict(sha256=digest(path), settings=settings, rows=rows)


if __name__ == '__main__':
    data = inspect(Path(sys.argv[1]).resolve())
    (HERE / 'reference.json').write_text(json.dumps(data, indent=2) + '\n')
