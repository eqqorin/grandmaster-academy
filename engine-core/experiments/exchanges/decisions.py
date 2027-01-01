"""Check build 367 and three new candidates on the same 102 decisions as round 191."""
import json,sys
from pathlib import Path
from contextlib import ExitStack
import chess.engine,chess.pgn
from verify import hashes,require,digest,here
from review import analyze

if __name__=='__main__':
    prior=here.parent/'conversion'
    trace=json.loads((prior/'revised-draw.json').read_text())
    rows={e['ply']:e for e in trace['decisions']}
    with (prior/'revised-external.pgn').open() as stream:
        games=[chess.pgn.read_game(stream) for _ in range(8)]
    game,=[g for g in games if g.headers['Round']=='191' and g.headers['Result']=='1/2-1/2']
    b=game.board()
    out=[]
    with ExitStack() as group:
        engines={}
        for key,path in zip(['previous','trade','direct','guard'],map(Path,sys.argv[1:]),strict=True):
            require(digest(path)==hashes[key])
            engines[key]=group.enter_context(chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120))
        for m in game.mainline_moves():
            ply=b.ply()+1
            if ply in rows:
                r=rows[ply]
                require(m.uci()==r['revised']['move'] and b.turn==chess.BLACK)
                result={k:analyze(e,b,r['budget']) for k,e in engines.items()}
                require(result['previous']==r['release'])
                out.append(dict(ply=ply,played=r['revised']['san'],budget=r['budget'],**result))
            b.push(m)
    require(len(out)==102 and b.is_repetition(3))
    print(json.dumps({k:sum(r[k]['san']==r['played'] for r in out) for k in engines}|dict(results=out),indent=2))
