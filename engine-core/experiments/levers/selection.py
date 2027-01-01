"""Apply the frozen selection, checking hashes, node bounds and every reported change."""
import json
import re
import sys
from pathlib import Path
from branches_cf import HERE, OLD, PARENT, audit, load, digest, require

ORDER=('rescue','break','both')
BENCH=OLD/'defending-bench.json'
FILES=('PLAN.md','breaks.rs','rescue.tests','build.sh','construct.py','branches_cf.py','selection.py',
       'parent.json','checks.json','../lifts/screen.py','../dispatch/defending-bench.json',
       '../dispatch/large.json','../dispatch/series.json','../dispatch/verified.json',
       '../escapes/book-check.json','../../scripts/gauntlet.py','../../scripts/browser_parity.mjs')


def checks(d):
    red=(d/'red.log').read_text()
    require('2 failed' in red and 'mirror_breaks' in red and 'mirror_rescues' in red)
    out={}
    for name in ORDER:
        log=(d/(name+'.log')).read_text()
        tests=sorted(re.findall(r'^test (\S+) \.\.\. ok$',log,flags=re.M))
        require('Finished `dev`' in log and 'warning:' not in log and 'FAILED' not in log)
        require(len(tests)==sum(map(int,re.findall(r'test result: ok\. (\d+) passed',log))))
        require({'start','kiwipete','avoid_mate_in_three_if_four_is_available'}<=set(tests))
        require(any(x.endswith('mirror_rescues') for x in tests)==(name!='break'))
        require(any(x.endswith('mirror_breaks') for x in tests)==(name!='rescue'))
        files={k:digest(d/name/k) for k in ('target/release/uci','src/search.rs','src/escapes.rs','src/movegen.rs')}
        require(all(v in log for v in files.values()))
        out[name]=dict(files=files,clippy=True,tests=tests)
    return out


def diff(a,b):
    require(all(a[k]==b[k] for k in ('puzzles','diagrams','extras')))
    counts=[]
    summary={}
    for group,limits,n in [('benchmark',('10000','20000'),1279),('drills',('500','4000'),80)]:
        for limit in limits:
            def read(v):
                z=v[group][limit]
                if group=='benchmark':
                    return z['solved'],z['missed']
                return z['correct'],dict(z['misses'])
            before,old=read(a)
            after,new=read(b)
            require(before+len(old)==after+len(new)==n)
            fixed=sorted(old.keys()-new.keys())
            lost=sorted(new.keys()-old.keys())
            changed=sorted(x for x in old.keys() & new.keys() if old[x]!=new[x])
            require(after-before==len(fixed)-len(lost))
            summary[limit]=dict(before=before,after=after,fixed=fixed,lost=lost,other=changed)
            counts.append(after-before)
    rank=[sum(counts[:2]),sum(counts[2:]),-sum(len(summary[k]['lost']) for k in ('10000','20000'))]
    return dict(eligible=min(counts[:2])>=-3 and min(counts[2:])>=-2,rank=rank,changes=summary)


def score(d):
    previous=load(BENCH)
    proof=load(d/'checks.json')
    base=load(d/'parent.json')
    require(base['engine']==previous['engine']==PARENT)
    out=dict(parent=audit(base),variants={})
    paths=list(FILES)
    for name in ORDER:
        paths.extend([name+'.json','bench-'+name+'.json'])
        native=load(d/(name+'.json'))
        bench=load(d/('bench-'+name+'.json'))
        require(proof[name]['files']['target/release/uci']==bench['engine']==native['engine'])
        require(proof[name]['clippy'] and len(proof[name]['tests'])>70)
        out['variants'][name]=dict(engine=native['engine'],lines=audit(native),**diff(previous,bench))
    valid=[k for k in ORDER if out['variants'][k]['eligible']]
    selected=max(valid,key=lambda k:out['variants'][k]['rank']) if valid else 'parent'
    winner=out['variants'][selected]['engine'] if valid else PARENT
    old=load(OLD/'screen.json')
    require(old['engines'][0]==load(OLD.parent/'lifts/bench-default.json')['engine'])
    require(old['engines'][2]==load(OLD/'verified.json')['sha256'])
    return dict(selected=selected,engines=[old['engines'][0],winner,old['engines'][2]]+([PARENT] if valid else []),
                book=digest(OLD.parent/'escapes/development.pgn'),old_series=digest(OLD/'series.json'),
                sources={p:digest(d/p) for p in paths},**out)


if __name__=='__main__':
    report=checks(Path(sys.argv[2])) if sys.argv[1]=='--checks' else score(Path(sys.argv[1]))
    print(json.dumps(report,indent=2))
