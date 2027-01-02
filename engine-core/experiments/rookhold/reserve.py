"""Confirm the ranking on disjoint positions only after the arm is fixed."""
from collections import defaultdict
from hashlib import sha256
import heapq
import json
from pathlib import Path
import sys
import chess.syzygy
import sample
from promotion import HERE,keys,digest,load,require,diagram


def reserve(directory,tables):
    prior=load(HERE/'keys.json')
    unseen=defaultdict(list)
    used={bytes.fromhex(k)[:6] for k in prior['keys']}
    path=directory/'3.bin'
    require(digest(path)==prior['streams'][2]['sha256'])
    raw=path.read_bytes()
    for start in range(0,len(raw),10):
        row=raw[start:start+10]
        if row[:6] in used:
            continue
        group=unseen[keys.group(row)]
        value=(-int.from_bytes(sha256(b'rookhold-reserve'+row).digest(),'big'),row)
        if len(group)<128:
            heapq.heappush(group,value)
        elif value>group[0]:
            heapq.heapreplace(group,value)
    rows=[r for k in sorted(unseen) for _,r in sorted(unseen[k],reverse=True)]
    require(len(rows)==768 and len({r[:6] for r in rows}-used)==768)
    keys.diagram=diagram
    return dict(keys=[r.hex() for r in rows],verified=keys.verify(rows,tables))


def compare(label,values,tables):
    previous=sample.SOURCE
    original=sample.inputs
    def selected():
        for k in load(HERE/'reserve.json')['keys']:
            row=bytes.fromhex(k)
            b,m,v=diagram(row)
            yield k,keys.group(row),b,m,v
    try:
        if values=='reserve':
            sample.SOURCE=digest(HERE/'reserve.json')
            sample.inputs=selected
        return sample.audit(tables,label,values)
    finally:
        sample.SOURCE=previous
        sample.inputs=original


def choose():
    static=load(HERE/'results.json')['all']
    cut=load(HERE/'cut-results.json')['all']
    require(static['parent']==cut['parent'] and static['positions']==cut['positions']==2058)
    label='cut' if cut['trial']>static['trial'] else 'trial'
    return dict(arm=label,engine=load(HERE/(label+'.json'))['engine'],
                original=[digest(HERE/(f+'.json')) for f in ('results','cut-results')])


if __name__=='__main__':
    command=sys.argv[1]
    if command=='--sample':
        result=reserve(*map(Path,sys.argv[2:]))
    elif command=='--cut':
        result=compare('cut','',Path(sys.argv[2]))
    elif command=='--fix':
        result=choose()
    elif command=='--run':
        require(choose()==load(HERE/'choice.json'))
        source=load(HERE/'reserve.json')
        sample.SOURCE=digest(HERE/'reserve.json')
        def held():
            for k in source['keys']:
                row=bytes.fromhex(k)
                b,m,v=diagram(row)
                yield k,keys.group(row),b,m,v
        sample.inputs=held
        result=sample.run(Path(sys.argv[2]))
    elif command=='--audit':
        require(choose()==load(HERE/'choice.json'))
        result={arm:compare(arm,'reserve',Path(sys.argv[2])) for arm in ('trial','cut')}
    else:
        raise ValueError(command)
    print(json.dumps(result,separators=(',',':') if command=='--run' else None,
                     indent=None if command=='--run' else 2))
