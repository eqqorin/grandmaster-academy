"""Recheck all four selected mistakes at one and four times the original nodes."""
from pathlib import Path
from contextlib import ExitStack
import sys,json,chess.engine
folder=Path(__file__).resolve().parent
sys.path[:0]=[str(folder.parent),str(folder.parent.parent/'initiative')]
from start import configure,digest,here
from review import analyze
ids=json.loads((folder/'builds.json').read_text())
data=json.loads((here/'mistakes.json').read_text())
games=list(map(json.loads,(here/'guard-start.jsonl').read_text().splitlines()))
results=[]
with ExitStack() as stack:
    engines={}
    for k,p in zip(['reference','tempo'],sys.argv[1:],strict=True):
        assert digest(Path(p))==ids[k]
        e=stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(Path(p).resolve()),timeout=180))
        if k=='reference':
            assert configure(e,True)==games[0]['reference']
        else:
            configure(e)
        engines[k]=e
    for g,r in zip(games,data,strict=True):
        for review in r['reviews']:
            side=g['game']['white']
            ply=(review['item']['turn']-1)*2+side
            b=chess.Board()
            for mv in g['game']['moves'].split()[:ply]: b.push_uci(mv)
            assert b.fen()==review['fen'] and b.turn==r['white']
            n=g['game']['search'][ply][0]
            assert n==review['item']['nodes']
            options=dict(review['forced'])
            for scale in (1,4):
                candidate=analyze(engines['tempo'],b,n*scale)
                old=review['picks']['guard-'+str(scale)]['san']
                name=candidate['san']
                if name not in options:
                    options[name]=analyze(engines['reference'],b,1000000,b.parse_san(name))
                results.append(dict(turn=b.fullmove_number,white=b.turn,scale=scale,budget=n*scale,
                                    old=old,old_cp=options[old]['score'],new=name,new_cp=options[name]['score'],
                                    trial=candidate,reference=options[name]))
assert len(results)==8
print(json.dumps(results,indent=2))
