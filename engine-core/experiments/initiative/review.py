"""Screen the first twelve post-opening decisions in each release game."""
from pathlib import Path
import sys
import json
import chess.engine
import chess.pgn

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parents[1] / 'scripts'))
from gauntlet import configure, digest

def analyze(engine, board, n, move=None):
    r = engine.analyse(board, chess.engine.Limit(nodes=n), game=object(),
                       root_moves=[move] if move else None)
    pv = r['pv']
    if move and pv[0] != move:
        raise ValueError('Different forced move')
    return dict(move=pv[0].uci(), san=board.san(pv[0]), score=r['score'].relative.score(mate_score=5000),
                depth=r['depth'], nodes=r['nodes'], line=board.variation_san(pv))

def scan(engine, g):
    b=g.board()
    white=g.headers['White'].startswith('gma-engine-')
    rows=[]
    boards=[]
    for m in g.mainline_moves():
        if b.ply()>=16 and b.turn==white:
            free=analyze(engine,b,40000)
            played=free if free['move']==m.uci() else analyze(engine,b,40000,m)
            rows.append(dict(ply=b.ply()+1,played=b.san(m),reference=free['san'],gap=free['score']-played['score']))
            boards.append((b.copy(),m))
            if len(rows)==12:
                break
        b.push(m)
    index=max(range(len(rows)),key=lambda i:rows[i]['gap'])
    b,m=boards[index]
    deep=analyze(engine,b,600000)
    options={m,b.parse_san(rows[index]['reference']),b.parse_uci(deep['move'])}
    forced={b.san(q):analyze(engine,b,600000,q) for q in sorted(options,key=lambda q:q.uci())}
    gap=forced[deep['san']]['score']-forced[b.san(m)]['score']
    return dict(round=int(g.headers['Round']),side='white' if white else 'black',screen=rows,
                selected=rows[index],fen=b.fen(),free=deep,forced=forced,gap=gap)

if __name__=='__main__':
    engine=Path(sys.argv[1])
    proof=json.loads((here/'verified.json').read_text())
    if digest(engine)!=proof['sha256']:
        raise ValueError('Reference changed')
    with chess.engine.SimpleEngine.popen_uci(str(engine.resolve()),timeout=120) as sf, (here/'release-external.pgn').open() as f:
        if configure(sf, True)!=proof['reference']:
            raise ValueError('Reference settings changed')
        results=[scan(sf,chess.pgn.read_game(f)) for _ in range(8)]
        if chess.pgn.read_game(f):
            raise ValueError('Extra games')
    print(json.dumps(results,indent=2))
