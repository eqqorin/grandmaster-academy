"""Measure decision changes on used openings and validated promotion defenses."""
import json
from pathlib import Path
import re
import sys
from collections import Counter,defaultdict
from build import HERE,BASE,require,digest,load
from speed import Engine,check,corpus,validate_lines,save
from promotion import diagram,keys


def metadata(work):
    p=work/'history/trial'
    log=(p.parent/'build.log').read_text()
    require('warning:' not in log and 'FAILED' not in log and 'Finished ' in log)
    tests=sorted(re.findall(r'^test (\S+) \.\.\. ok$',log,flags=re.M))
    require(sum(map(int,re.findall(r'test result: ok\. (\d+) passed',log)))==len(tests)==78)
    require({'start','kiwipete','search::capture_history_order','search::capture_history_feedback'}<=set(tests))
    red=(p.parent/'red.log').read_text()
    require('missing capture preference' in red and 'missing beta reward' in red)
    require(digest(p/'src/search/capture.rs')==digest(HERE/'capture.rs'))
    require(digest(p/'src/movegen.rs')==load(HERE/'fixed.json')['builds']['base']['movegen'])
    require((p/'parity.txt').read_bytes()==(HERE/'parity.txt').read_bytes())
    return dict(engine=digest(p/'target/release/uci'),search=digest(p/'src/search.rs'),
                movegen=digest(p/'src/movegen.rs'),tests=tests,clippy=True,
                wasm=digest(p/'wasmcheck/wasm/gma_engine_bg.wasm'),parity=digest(p/'parity.txt'))


def search(work):
    data=metadata(work)
    data.update(parent=load(HERE/'fixed.json')['builds']['base']['engine'],fixed=digest(HERE/'fixed.json'),
                keys=digest(HERE/'keys.json'),nodes=12000)
    data['openings']=[]
    data['defenses']=[]
    with Engine(work/'history/trial/target/release/uci') as e:
        def one(b):
            e.reset()
            line,_=e.go(b,'nodes 12000')
            check(b,line)
            return line
        for b in corpus('fixed'):
            data['openings'].append(one(b))
        for k in load(HERE/'keys.json')['keys']:
            data['defenses'].append(one(diagram(bytes.fromhex(k))[0]))
    return data


def audit():
    data=load(HERE/'pilot.json')
    old=load(HERE/'fixed.json')
    control=load(HERE/'sample.json')
    puzzles=load(HERE/'keys.json')
    require(data['parent']==old['builds']['base']['engine']==control['engine']!=data['engine'])
    require(data['movegen']==old['builds']['base']['movegen'])
    require(data['nodes']==control['nodes']==12000)
    require(data['parity']==digest(HERE/'history-parity.txt')==digest(HERE/'parity.txt'))
    for k in ('fixed','keys'):
        require(data[k]==digest(HERE/(k+'.json')))
    openings=list(corpus('fixed'))
    validate_lines(old,openings,12000)
    def compare(board,a,b):
        for line in (a,b):
            check(board,line)
            require(0<line[0]<=12000 and line[1]>0)
        return Counter(rows=1,changed=int(a[-1].split()[0]!=b[-1].split()[0]),
                       deeper=int(a[1]<b[1]),shallower=int(a[1]>b[1]))
    ordinary=Counter()
    for b,a,x in zip(openings,old['lines'],data['openings'],strict=True):
        ordinary.update(compare(b,a,x))
    defenses=Counter()
    groups=defaultdict(Counter)
    examples={}
    for k,(_,a),x in zip(puzzles['keys'],control['samples'],data['defenses'],strict=True):
        row=bytes.fromhex(k)
        b,key,_=diagram(row)
        v=compare(b,a,x)
        u,w=(b.parse_uci(line[-1].split()[0]) for line in (a,x))
        v.update(parent=int(u==key),history=int(w==key),
                 gains=int(w==key and u!=key),losses=int(w!=key and u==key))
        tag=keys.group(row)
        if (u==key)!=(w==key):
            examples.setdefault(tag+('-gain' if w==key else '-loss'),
                dict(key=k,fen=b.fen(),best=b.san(key),parent=b.san(u),history=b.san(w)))
        groups[tag].update(v)
        defenses.update(v)
    require(defenses['rows']==puzzles['sample'] and ordinary['rows']==184)
    require(defenses['parent']==load(HERE/'outcomes.json')['total']['searched'])
    require(puzzles['exercises']==load(HERE/'answers.json')['total'][0])
    require(sum(x['rows'] for x in load(HERE/'masks.json')['masks'])==puzzles['exercises'])
    return dict(pilot=digest(HERE/'pilot.json'),sample=digest(HERE/'sample.json'),openings=ordinary,defenses=defenses,
                by_class=dict(sorted(groups.items())),examples=examples)


if __name__=='__main__':
    if sys.argv[1:]==['--audit']:
        require(audit()==load(HERE/'compare.json'))
    elif sys.argv[1]=='--search':
        save('pilot.json',search(Path(sys.argv[2])))
        sys.exit(0)
    elif sys.argv[1:]==['--compare']:
        with (HERE/'compare.json').open('x') as f:
            print(json.dumps(audit(),indent=2),file=f)
    else:
        raise ValueError('mode')
    report=audit()
    print(report['openings'],report['defenses'])
