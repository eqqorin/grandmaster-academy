"""Reconstruct every emergency decision in the 150 ms games."""
from pathlib import Path
from contextlib import ExitStack
import json
import sys
import chess.engine
from assess import configure, digest, result, analyze, HERE, STOCKFISH


def replay(paths):
    report=json.loads((HERE/'repeat.json').read_text())
    hashes=list(map(digest,paths))
    old=json.loads((HERE/'baseline.json').read_text())['sha256'][0]
    if hashes!=[old,*report['sha256']] or hashes[-1]!=STOCKFISH:
        raise ValueError('Unexpected versions')
    records=[]
    with ExitStack() as stack:
        engines=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p),timeout=120))
                 for p in paths]
        settings=configure(engines[-1],True)
        for index,g in enumerate(report['games']):
            b=chess.Board()
            for i,(token,(nodes,depth)) in enumerate(zip(g['moves'].split(),g['search'],strict=True)):
                if depth==0 and g['white']==i%2:
                    e=engines[1 if g['version']=='default' else 2]
                    previous=result(engines[0],b,1)
                    fallback=result(e,b,1)
                    if nodes==0 and fallback['move']!=token:
                        raise ValueError('Emergency move did not replay')
                    best,pv=analyze(engines[-1],b,300000)
                    forced={}
                    for m in dict.fromkeys([token,previous['move'],fallback['move'],pv[0].uci()]):
                        mv=b.parse_uci(m)
                        value,line=analyze(engines[-1],b,300000,mv)
                        forced[b.san(mv)]=dict(cp=value,line=b.variation_san(line[:10]))
                    r=dict(game=index+1,ply=i+1,elapsed_ms=g['elapsed_ms'][0][i//2],nodes=nodes,
                           fen=b.fen(),moves=' '.join(m.uci() for m in b.move_stack),played=b.san(b.parse_uci(token)),
                           previous=previous,fallback=fallback,best=b.san(pv[0]),unrestricted_cp=best,forced=forced)
                    records.append(r)
                    print(r['game'],r['ply'],r['played'],r['best'],{k:v['cp'] for k,v in forced.items()})
                b.push_uci(token)
    return dict(sha256=hashes,settings=settings,reference_nodes=300000,records=records)


if __name__=='__main__':
    data=replay([Path(p).resolve() for p in sys.argv[1:]])
    (HERE/'observed.json').write_text(json.dumps(data,indent=2)+'\n')
