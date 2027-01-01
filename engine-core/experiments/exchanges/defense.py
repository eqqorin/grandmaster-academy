"""Recheck the actual defensive choices from the previous 110-move draw."""
from verify import require, here, digest, hashes
from review import analyze, configure
from pathlib import Path
from contextlib import ExitStack
import chess.engine, chess.pgn
import sys, json

def measure(sf,engines,b,move):
    trial,=[d for d in json.loads((here/'decisions.json').read_text())['results'] if d['ply']==44]
    old=json.loads((here.parent/'conversion/defense.json').read_text())
    require(b.fen()==old['fen'] and move.uci()==old['best']['move'])
    budget=trial['budget']
    rows=[]
    targets={move.uci()}
    for size in [budget,2*budget,5*budget,10*budget]:
        choices={key:analyze(engine,b,size) for key,engine in engines.items()}
        if size==budget:
            require(all(trial[k]==choices[k] for k in engines))
        rows.append(dict(nodes=size,choices=choices))
        targets.update(v['move'] for v in choices.values())
    forced={m:analyze(sf,b,2000000,b.parse_uci(m)) for m in sorted(targets)}
    require(all(forced[k]==v for k,v in old['forced'].items()))
    return dict(fen=b.fen(),played=b.san(move),tests=rows,forced=forced)

if __name__=='__main__':
    prior=here.parent/'conversion'
    with (prior/'revised-external.pgn').open() as f:
        games=[chess.pgn.read_game(f) for _ in range(8)]
    g,=[g for g in games if g.headers['Round']=='191' and g.headers['Result']=='1/2-1/2']
    b=g.board()
    for m in g.mainline_moves():
        if b.ply()==43:break
        b.push(m)
    with ExitStack() as stack:
        engines={}
        for key,path in zip(['reference','direct','guard'],map(Path,sys.argv[1:]),strict=True):
            require(digest(path)==hashes[key])
            engines[key]=stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=180))
        sf=engines.pop('reference')
        require(configure(sf,True)==json.loads((prior/'verified.json').read_text())['reference'])
        print(json.dumps(measure(sf,engines,b,m),indent=2))
