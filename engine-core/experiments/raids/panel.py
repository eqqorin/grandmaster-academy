"""Check the queen capture extension on every larger-gap case in priority."""
import json,sys,re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import chess.engine
from build import HERE,TRIAL,OLD,BASE,require,digest
STUDY=Path('engine-core/experiments/priority').resolve()
sys.path.insert(0,str(STUDY))
import revisit
from revisit import LIMIT,check,search,configure,load
NATIVE=TRIAL/'target/release/uci'
PARENT=OLD/'target/release/uci'


def cases():
    earlier=load(STUDY/'revisit.json')
    verify=revisit.audit(earlier)
    require(verify==load(STUDY/'confirmed.json'))
    require(len(verify['rows'])==12)
    for (b,item),info in zip(revisit.cases(),verify['rows'],strict=True):
        require(item['game']==info['game'] and item['nodes']==info['nodes'])
        yield b,info


def choices(lines,info):
    return sorted({v['choice'] for v in lines}-info['scores'].keys())


def headers():
    screen=load(STUDY/'screen.json')
    require(digest(PARENT)==BASE==screen['engines'][3])
    require(digest(HERE/'PLAN.md')=='d5a6a7358bc00d3c37a4c0ec177aefcc1136133ce7a8db8dd2e1233959fde68a')
    build=(HERE/'build.log').read_text()
    tests=sorted(re.findall(r'^test (\S+) \.\.\. ok$',build,flags=re.M))
    require(len(tests)==77 and 'kiwipete' in tests)
    require('warning:' not in build and 'FAILED' not in build and 'Finished ' in build)
    require('1279 positions matched at 10000 nodes. Perft 4 passed.' in build)
    return dict(plan=digest(HERE/'PLAN.md'),source=digest(STUDY/'revisit.json'),
                parent=BASE,trial=digest(NATIVE),ref=screen['engines'][2],tests=tests,
                rust=digest(TRIAL/'src/search.rs'),wasm=digest(TRIAL/'wasmcheck/wasm/gma_engine_bg.wasm'))


def run(ref):
    meta=headers()
    require(digest(ref)==meta['ref'])
    items=list(cases())
    def open_engine(path):
        return chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=180)
    def worker(i):
        rows=[]
        with open_engine(PARENT) as p,open_engine(NATIVE) as t,open_engine(ref) as sf:
            configure(p)
            configure(t)
            require(configure(sf,True)==load(STUDY/'verified.json')['reference'])
            for b,r in items[i::3]:
                lines=[search(p,b,r['nodes']),search(t,b,r['nodes']),search(t,b,LIMIT)]
                extra=[search(sf,b,LIMIT,m) for m in choices(lines,r)]
                rows.append(dict(game=r['game'],lines=lines,extra=extra))
                print(r['game'],file=sys.stderr,flush=True)
        return rows
    with ThreadPoolExecutor(max_workers=3) as pool:
        data=[v for block in pool.map(worker,range(3)) for v in block]
    return dict(header=meta,rows=sorted(data,key=lambda v:v['game']))


def audit(record):
    meta=record['header']
    require(meta['plan']==digest(HERE/'PLAN.md') and meta['source']==digest(STUDY/'revisit.json'))
    require(meta['ref']==load(STUDY/'screen.json')['engines'][2] and meta['parent']==BASE)
    panels={'game':[],'deep':[]}
    for (b,r),row in zip(cases(),record['rows'],strict=True):
        require(row['game']==r['game'])
        n=r['nodes']
        for line,limit in zip(row['lines'],[n,n,LIMIT],strict=True):
            check(b,line,limit)
            require(0<line['used']<=limit)
        scores=r['scores'].copy()
        for m,v in zip(choices(row['lines'],r),row['extra'],strict=True):
            check(b,v,LIMIT)
            require(m==v['choice'])
            scores[m]=v['score']
        a,y,z=[v['choice'] for v in row['lines']]
        for name,old,new in [('game',a,y),('deep',r['old'],z)]:
            ref=r['reference']
            normal=all(abs(scores[m])<4000 for m in (ref,old,new))
            panels[name].append(dict(game=r['game'],ref=ref,old=old,new=new,
                                     old_gap=scores[ref]-scores[old] if normal else None,
                                     new_gap=scores[ref]-scores[new] if normal else None,
                                     delta=scores[new]-scores[old] if normal else None))
    def describe(rows):
        valid=[s for s in rows if s['delta'] is not None]
        return dict(changes=sum(s['old']!=s['new'] for s in rows),
                    excluded=len(rows)-len(valid),better=sum(s['delta']>0 for s in valid),
                    worse=sum(s['delta']<0 for s in valid),
                    old=sum(s['old_gap'] for s in valid),new=sum(s['new_gap'] for s in valid))
    groups={name:describe(rows) for name,rows in panels.items()}
    target=[v['delta'] for v in panels['game'] if v['game'] in (9,13)]
    require(len(target)==2)
    keep=(all(s['excluded']==0 and s['new']<=s['old'] for s in groups.values())
          and all(t['delta']>-100 for v in panels.values() for t in v)
          and min(target)>=0 and max(target)>0)
    return dict(keep=keep,targets=target,groups=groups,extra=sum(len(v['extra']) for v in record['rows']),
                panels=panels)


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(audit(load(HERE/'lines.json')),indent=2))
    else:
        data=run(Path(sys.argv[1]))
        audit(data)
        print(json.dumps(data,indent=2))
