"""Stress test recorded pushes and evaluate each distinct changed move pair."""
from contextlib import ExitStack
from pathlib import Path
import sys
import chess.engine
from reference import configure, digest, result, STOCKFISH
from sample import board
from research import read, write, grade


def replay(paths):
    if digest(paths[2])!=STOCKFISH:
        raise ValueError('Wrong reference')
    data=dict(sha256=list(map(digest,paths)),records=[])
    with ExitStack() as stack:
        a,c,sf=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p),timeout=180))
                for p in paths]
        configure(a)
        configure(c)
        data['settings']=configure(sf,True)
        for i,r in enumerate(read('played')):
            b=board(r)
            row=dict(index=i,steps=[])
            for n in (10000,20000,50000,89792,200000):
                v,w=result(a,b,n),result(c,b,n)
                row['steps'].append(dict(nodes=n,default=v,trial=w))
                if v['move']!=w['move']:
                    print(i,n,v['san'],w['san'],flush=True)
            data['records'].append(row)
        for r in data['records']:
            i=r['index']
            b=board(read('played')[i])
            estimates={}
            for s in r['steps']:
                k=(s['default']['move'],s['trial']['move'])
                if k[0]==k[1]:
                    continue
                if k not in estimates:
                    estimates[k]=grade(sf,b,s,1000000)
                    print('deep',i,k,estimates[k]['delta'],flush=True)
                s['deeper']=estimates[k]
    write('observed',data)


if __name__=='__main__':
    replay([Path(p).resolve() for p in sys.argv[1:]])
