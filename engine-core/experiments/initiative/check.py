"""Full-history diagnostics and tactical first-move comparisons at a fixed budget."""
from pathlib import Path
import chess.engine
import chess.pgn
import json
import sys
from hashlib import sha256

HERE = Path(__file__).resolve().parent
OLD = HERE.parent / 'quietpairs'


def positions():
    rows = json.loads((OLD/'confirmed.json').read_text())['rows']
    with (OLD/'quietpairs-external.pgn').open() as f:
        games = [chess.pgn.read_game(f) for _ in range(24)]
    for case in rows:
        game = games[case['game']-1]
        b = game.board()
        for m in game.mainline_moves():
            if b.ply()+1 == case['ply']:
                break
            b.push(m)
        if game.errors or b.fen() != case['fen'] or b.san(m) != case['played']:
            raise ValueError(case)
        yield case, b


def line(engine,b,n):
    r = engine.analyse(b,chess.engine.Limit(nodes=n), game=object())
    if not 0 < r['nodes'] <= n or r['depth'] <= 0:
        raise ValueError(r)
    return dict(move=b.san(r['pv'][0]), depth=r['depth'], nodes=r['nodes'],
                score=str(r['score'].relative), line=b.variation_san(r['pv']))


def measure(exe):
    with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()), timeout=120) as engine:
        cases = [dict(game=c['game'], played=c['played'], original=line(engine,b,c['nodes']),
                      retry=line(engine,b,240000)) for c,b in positions()]
        puzzles = json.loads((HERE.parents[2]/'assets/problems.json').read_text())
        by_fen = {p[1]:p for p in puzzles if p[4]!='mateIn1'}
        if len(by_fen)!=1279:
            raise ValueError('bank changed')
        hits = []
        depth = 0
        for key,fen,solution,*_ in by_fen.values():
            b=chess.Board(fen)
            r=engine.analyse(b,chess.engine.Limit(nodes=10000),game=object())
            if not 0 < r['nodes'] <= 10000 or not r['depth']:
                raise ValueError(key)
            depth+=r['depth']
            if r['pv'][0].uci()==solution[0]:
                hits.append(key)
        return dict(binary=sha256(exe.read_bytes()).hexdigest(), cases=cases,
                    solved=len(hits), meanDepth=round(depth/len(by_fen),4), hits=hits)


if __name__=='__main__':
    print(json.dumps(measure(Path(sys.argv[1])),indent=2))
