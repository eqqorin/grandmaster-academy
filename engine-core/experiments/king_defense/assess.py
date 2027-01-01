"""Grade the training positions and independent choices. Keep the opponent external."""
from contextlib import ExitStack
from pathlib import Path
from collections import Counter
import json
import sys
import chess.engine
from selection import HERE, CORE, board, eligible
sys.path.insert(0,str(HERE.parent / 'pawn_center'))
from targets import STOCKFISH, analyze, configure, digest, result
sys.path.insert(0,str(CORE))
from experiments.pawn_center.openings import grade
from audit import compare


def development(engines):
    data=json.loads((HERE.parent / 'pawn_center/losses.json').read_text())
    decisions=[]
    for r in data['decisions'][:2]:
        b=board(r)
        seen={}
        choices=[]
        for step in r['sweep']:
            n=step['nodes']
            old,new=[result(e,b,n) for e in engines[:2]]
            if old!=step['default']:
                raise ValueError('Original decision failed to reproduce')
            choices.append(dict(nodes=n,default=old,trial=new))
            for response in [old,new]:
                san=response['san']
                if san not in seen:
                    score,pv=analyze(engines[2],b,1000000,b.parse_san(san))
                    seen[san]=dict(cp=score,line=b.variation_san(pv[:12]))
        best,pv=analyze(engines[2],b,1000000)
        target=b.san(pv[0])
        print(r['played'],target,[(t['nodes'],t['trial']['san']) for t in choices],
              {k:v['cp'] for k,v in seen.items()},flush=True)
        decisions.append(dict(fen=b.fen(),moves=r['moves'],budget=r['budget'],default=r['played'],
                              target=target,cp=best,sweep=choices,reference=seen))
    return dict(reference_nodes=1000000,decisions=decisions)


def independent(engines,*,folder=HERE,build_board=board):
    rows=json.loads((folder/'positions.json').read_text())
    if len(rows)!=64:
        raise ValueError('Expected 64 roots')
    records=[]
    for i,source in enumerate(rows[:48]):
        b=build_board(source)
        old,new=[result(e,b,20000) for e in engines[:2]]
        r=dict(index=i,default=old,trial=new)
        if old['move']!=new['move']:
            r['reference']=grade(engines[2],b,r,300000)
            print(i,old['san'],new['san'],r['reference']['delta'],flush=True)
        records.append(r)
    for r in records:
        if abs(r.get('reference',{}).get('delta',0))>=50:
            r['deeper']=grade(engines[2],build_board(rows[r['index']]),r,1000000)
    for key in ('reference','deeper'):
        deltas=[r[key]['delta'] for r in records if key in r]
        print(key,len(deltas),Counter((x>0)-(x<0) for x in deltas),sum(deltas),flush=True)
    return dict(nodes=20000,reference_nodes=300000,recheck_nodes=1000000,records=records)


def screen(mode,paths):
    if len(paths)!=3 or digest(paths[2])!=STOCKFISH or digest(paths[0])==digest(paths[1]):
        raise ValueError('Unexpected engines')
    if mode=='puzzles':
        data=compare(paths[:2],10000,selector=eligible,subset='defense')
        if data['defense']['count']+data['other']['count']!=1279 or data['other']['signatures_changed']:
            raise ValueError('Root isolation failed')
        print(data['defense'],data['other'],flush=True)
        return data
    with ExitStack() as stack:
        engines=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p),timeout=120))
                 for p in paths]
        for e in engines[:2]:
            configure(e)
        settings=configure(engines[2],True)
        report={'decisions':development,'independent':independent}[mode](engines)
        return dict(sha256=list(map(digest,paths)),settings=settings,**report)


if __name__=='__main__':
    mode=sys.argv[1]
    data=screen(mode,[Path(p).resolve() for p in sys.argv[2:]])
    (HERE/(mode+'.json')).write_text(json.dumps(data,indent=2)+'\n')
