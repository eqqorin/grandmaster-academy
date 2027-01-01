"""Measure whether a disagreement depends on unequal completed depths."""
import sys,json,chess.engine,re
from pathlib import Path
from contextlib import ExitStack
from spot import HERE,study,load,digest,require,inputs,configure

CAP=1200000


def run(files=None,raw=None):
    obs=load(HERE/'observations.json')
    builds=[load(HERE/'lock.json')['engines'][0],obs['binary']]
    _,report=study(raw=obs)
    out=dict(builds=builds,cap=CAP,cases=[])
    summary=[]
    with ExitStack() as stack:
        if files:
            require(list(map(digest,files))==builds)
            eng=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=180)) for p in files]
            for e in eng:configure(e)
        for j,(b,r,n,d) in enumerate(inputs()):
            game=r['game']
            rows=[item for item in report if item['game']==game]
            require(len(rows)==2 and [v['target'] for v in rows]==[n,600000])
            top=max(item[tag][1] for item in rows for tag in ['control','trial'])
            probes={}
            for depth in range(5,top+1):
                key=str(depth)
                pair=[]
                for i in range(2):
                    if files:
                        res=eng[i].analyse(b,chess.engine.Limit(nodes=CAP,depth=depth),game=object())
                        pos=[res['nodes'],res['depth'],b.san(res['pv'][0]),b.variation_san(res['pv'])]
                    else:
                        pos=raw['cases'][j]['probes'][key][i]
                    nodes,done,move,pv=pos
                    require(0<nodes<=CAP and 0<done<=depth and (done==depth or nodes==CAP))
                    path=b.copy()
                    # The exported string uses SAN with standard move numbers.
                    moves=[]
                    for s in re.sub(r'\d+\.+',' ',pv).split():
                        moves.append(path.push_san(s))
                    require(moves and b.san(moves[0])==move and b.variation_san(moves)==pv)
                    pair.append(pos)
                probes[key]=pair
            out['cases'].append(dict(game=game,fen=b.fen(),probes=probes))
            for item in rows:
                picks=[item[tag][0] for tag in ['control','trial']]
                depths=[item[tag][1] for tag in ['control','trial']]
                actual=[probes[str(dep)][i][2] for i,dep in enumerate(depths)]
                common=min(depths)
                shared=probes[str(common)]
                require(all(rec[1]==common for rec in shared))
                same=[rec[2] for rec in shared]
                summary.append(dict(game=game,nodes=item['target'],depths=depths,choices=picks,
                                    reproduced=[u==v for u,v in zip(actual,picks,strict=True)],
                                    fixed=same,cost=[rec[0] for rec in shared]))
    require(len(summary)==10)
    if not files:require(out==raw)
    return out,summary


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        result=run(raw=load(HERE/'depths.json'))[1]
    else:
        result=run(list(map(Path,sys.argv[1:])))[0]
    print(json.dumps(result,indent=2))
