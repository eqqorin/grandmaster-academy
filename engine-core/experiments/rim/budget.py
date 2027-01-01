"""Compare five known early decisions. All histories are from offline games."""
from pathlib import Path
from contextlib import ExitStack
import sys,json,chess.engine
HERE=Path(__file__).resolve().parent
OLD=HERE.parent/'invasion'
sys.path.insert(0,str(OLD))
from confirm import trial,N
from loss import games,load,digest,require,check,search,configure

CASES=OLD/'confirmed.json'
LOG=OLD/'invasion-external.jsonl'


def inputs():
    rows=trial(data=load(OLD/'confirmation.json'))[1]
    require(rows==load(CASES))
    items={r['game']-1:r for r in rows}
    source=load(OLD/'matches.json')['invasion-external']
    require(source['log_sha256']==digest(LOG))
    play=[g for l in LOG.read_text().splitlines()[1:-1] for g in json.loads(l)['games']]
    for i,cases in games():
        if i not in items:continue
        row=items[i]
        g=play[i]
        for b,played in cases:
            if b.ply()+1==row['ply']:
                n,depth=g['search'][b.ply()-16]
                require(n>0 and depth>0 and row['played']==played)
                require(b.san(b.parse_uci(g['moves'].split()[b.ply()-16]))==played)
                yield b,row,n,depth
                break
        else:raise ValueError('missing choice')


def study(files=None,raw=None):
    ids=load(HERE/'lock.json')['engines']
    report=[]
    binary=digest(files[-1]) if files else raw['binary']
    require(binary not in ids and len(binary)==64)
    evidence=dict(binary=binary,source=digest(HERE/'scout.py'),cases=digest(CASES),rows=[])
    saved=load(OLD/'early.json')
    with ExitStack() as stack:
        if files:
            require([digest(f) for f in files]==[ids[2],ids[0],binary])
            sf,base,new=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=240)) for p in files]
            require(configure(sf,True)==load(OLD/'verified.json')['reference'])
            for e in (base,new):configure(e)
        else:
            rows=iter(raw['rows'])
        for b,row,n,d in inputs():
            i=row['game']-1
            control=saved['games'][i][-1][3][0]
            if files:
                results=[[search(base,b,n),search(new,b,n)],[control,search(new,b,600000)]]
            else:
                results,extra=next(rows)
            require(results[1][0]==control)
            scores=dict(row['scores'])
            unseen=sorted({x['choice'] for t in results for x in t}-scores.keys())
            if files:extra=[search(sf,b,N,m) for m in unseen]
            for m,r in zip(unseen,extra,strict=True):
                check(b,r,N)
                require(m==r['choice'])
                scores[m]=r['score']
            evidence['rows'].append([results,extra])
            for amount,pair in zip([n,600000],results,strict=True):
                for r in pair:
                    check(b,r,amount)
                    require(r['used']<=amount)
                a,c=pair
                report.append(dict(game=i+1,target=amount,original=[row['played'],d],
                                   control=[a['choice'],a['depth'],scores[a['choice']]],
                                   trial=[c['choice'],c['depth'],scores[c['choice']]],
                                   delta=scores[c['choice']]-scores[a['choice']]))
    require(len(report)==10)
    if not files:require(evidence==raw)
    return evidence,report


def bank(binary):
    results=[]
    for n,name in [(10000,'bank'),(60000,'deep')]:
        a=load(OLD/('parent-'+name+'.json'))
        b=load(HERE/('tactics-'+str(n)+'.json'))
        require(a['binary']==load(HERE/'lock.json')['engines'][0] and b['binary']==binary)
        require(a['positions']==b['positions']==1279 and a['bank']==b['bank'])
        for c in (a,b):
            require(c['requested_nodes']==n and 0<c['max_nodes']<=n and c['correct']==len(set(c['hits'])))
        old,new=set(a['hits']),set(b['hits'])
        results.append(dict(n=n,solved=[len(old),len(new)],gained=sorted(new-old),lost=sorted(old-new),
                            depths=[a['median_depth'],b['median_depth']]))
    return results


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        evidence,report=study(raw=load(HERE/'observations.json'))
        print(json.dumps(dict(cases=report,bank=bank(evidence['binary'])),indent=2))
    else:
        print(json.dumps(study(files=list(map(Path,sys.argv[1:])))[0],indent=2))
