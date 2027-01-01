"""Recheck the largest disagreement in the 110-move draw."""
from verify import require, here, digest, hashes
from review import analyze, configure
from contrast import read
from pathlib import Path
import chess.engine, chess.pgn
import sys, json

if __name__=='__main__':
    path=Path(sys.argv[1])
    require(digest(path)==hashes['reference'])
    case=max(read('contrast')['differences'],key=lambda d:abs(d['delta']))
    with (here/'revised-external.pgn').open() as f:
        games=[chess.pgn.read_game(f) for _ in range(8)]
    g,=[g for g in games if g.headers['Round']=='191' and g.headers['Result']=='1/2-1/2']
    b=g.board()
    for m in g.mainline_moves():
        if b.ply()+1==case['ply']:
            break
        b.push(m)
    require(m.uci()==case['revised']['move'] and b.turn==chess.BLACK)
    with chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=150) as sf:
        require(configure(sf,True)==read('verified')['reference'])
        best=analyze(sf,b,2000000)
        moves=sorted({best['move'],case['release']['move'],case['revised']['move']})
        checks={k:analyze(sf,b,2000000,b.parse_uci(k)) for k in moves}
        delta=checks[case['revised']['move']]['score']-checks[case['release']['move']]['score']
        print(json.dumps(dict(ply=case['ply'],fen=b.fen(),best=best,forced=checks,delta=delta),indent=2))
