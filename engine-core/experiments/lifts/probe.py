"""Compare full-history choices at the three stages of a queen attack."""
from pathlib import Path
import json
import sys
import chess
import chess.engine

shelter = Path('engine-core/experiments/shelter')
sys.path.insert(0,str(shelter.resolve()))
from review import configure, digest, search


def examine(engine):
    source = shelter/'retest-10000.json'
    case, = [row for row in json.loads(source.read_text())['changes'] if row['id']=='06O8q']
    b = chess.Board(case['fen'])
    trials = []
    with chess.engine.SimpleEngine.popen_uci(str(engine.resolve()),timeout=60) as e:
        configure(e)
        for move in (None,'Qxg6+','Kf8','Ra3'):
            if move:
                b.push_san(move)
            lines = [search(e,b,n) for n in (4000,10000,20000,40000,80000,160000,320000)]
            trials.append(dict(fen=b.fen(),choices=lines))
            print([r['choice'] for r in lines],file=sys.stderr)
    return dict(source=digest(source),engine=digest(engine),cases=trials)


if __name__=='__main__':
    print(json.dumps(examine(Path(sys.argv[1])),indent=2))
