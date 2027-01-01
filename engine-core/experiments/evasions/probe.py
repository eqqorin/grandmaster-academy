"""Run both pin trials from full game histories at the original budgets."""
from pathlib import Path
import sys
import json
import hashlib
import chess.engine
import chess.pgn

here = Path(__file__).resolve().parent
original = here.parent/'initiative'
sys.path.insert(0,str(original))
from check import line, measure
from retry import positions


def opening():
    with (original/'longer/start.pgn').open() as games:
        for row in json.loads((original/'longer/opening.json').read_text()):
            game = chess.pgn.read_game(games)
            b = game.board()
            for move in game.mainline_moves():
                if b.ply()+1 == row['selected']['ply']:
                    break
                b.push(move)
            if game.errors or b.fen()!=row['fen'] or b.san(move)!=row['selected']['played']:
                raise ValueError('Standard opening replay failed')
            yield b,row


def run(binary,bank):
    if hashlib.sha256(binary.read_bytes()).hexdigest()!=bank['binary']:
        raise ValueError('Tactics from a different build')
    with chess.engine.SimpleEngine.popen_uci(str(binary.resolve()), timeout=120) as engine:
        sample = [dict(round=r['round'],side=r['side'],played=r['selected']['played'],
                       reference=r['free']['san'],**line(engine,b,n)) for b,(n,_),r in positions()]
        start = [dict(side=r['side'],played=r['selected']['played'],reference=r['reference']['san'],
                      **line(engine,b,r['nodes'])) for b,r in opening()]
    return dict(binary=bank['binary'],solved=bank['solved'],mean_depth=bank['meanDepth'],
                prior_failures=bank['cases'],selected=sample,opening=start)


if __name__=='__main__':
    results = {}
    for name,binary in zip(('firstpass','pins'),map(Path,sys.argv[1:3]),strict=True):
        bank = measure(binary) if len(sys.argv)==3 else json.loads(Path(sys.argv[3+len(results)]).read_text())
        if not results:
            baseline=set(bank['hits'])
        results[name]=run(binary,bank)
        results[name].update(gains=sorted(set(bank['hits'])-baseline),losses=sorted(baseline-set(bank['hits'])))
    print(json.dumps(results,indent=2))
