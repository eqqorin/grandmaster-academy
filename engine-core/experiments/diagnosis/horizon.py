"""Separate optimism about a forecast position from optimism about getting there."""
import sys,json,chess.engine
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from trace import here, analyze, ids, require, digest, worker, setup, tasks


def check(item):
    rec,trial=item
    name,i,ms,opening,g=rec
    require(i==trial['round'] and (g['white']==0)==(trial['side']=='white'))
    b=chess.Board()
    for token in (opening+' '+g['moves']).split()[:trial['selected']['ply']-1]:
        b.push_uci(token)
    require(b.fen()==trial['fen'])
    budget=trial['budget']
    options={}
    ref=b.parse_uci(trial['free']['move'])
    options[ref.uci()]=analyze(worker.sf,b,200000,ref)
    rows=[]
    for mul in (1,4,10):
        r=worker.rel.analyse(b,chess.engine.Limit(nodes=budget*mul),game=object())
        pv=r['pv']
        m=pv[0]
        score=r['score'].relative.score(mate_score=5000)
        if mul<=4:
            old=trial['choices'][int(mul==4)]
            require(old['move']==m.uci() and old['depth']==r['depth'] and score==old['score'])
        if m.uci() not in options:
            options[m.uci()]=analyze(worker.sf,b,200000,m)
        leaf=b.copy()
        for mv in pv:
            require(mv in leaf.legal_moves)
            leaf.push(mv)
        if leaf.outcome(claim_draw=True) is not None:
            winner=leaf.outcome(claim_draw=True).winner
            end=0 if winner is None else (5000 if winner==b.turn else -5000)
        else:
            end=analyze(worker.sf,leaf,200000)['score']*(1 if leaf.turn==b.turn else -1)
        root=options[m.uci()]['score']
        rows.append(dict(multiplier=mul,move=b.san(m),depth=r['depth'],nodes=r['nodes'],pv=b.variation_san(pv),
                         expected=score,reference_root=root,reference_end=end,
                         overestimate=score-root,leaf_delta=score-end,line_delta=end-root,
                         opportunity_cost=options[ref.uci()]['score']-root))
    return dict(round=i,side=trial['side'],budget=budget,fen=b.fen(),reference=b.san(ref),
                options=options,rows=rows)


if __name__=='__main__':
    sf,rel=map(Path,sys.argv[1:3])
    require([digest(sf),digest(rel)]==[ids['reference'],ids['direct']])
    base=here.parent/'exchanges'
    data=zip(tasks(base,['direct-external','direct-longer']),json.loads((base/'losses.json').read_text()),strict=True)
    with ExitStack() as stack, ThreadPoolExecutor(max_workers=1,initializer=setup,initargs=(stack,sf,rel)) as pool:
        for record in pool.map(check,data):
            print(json.dumps(record,separators=(',',':')),flush=True)
