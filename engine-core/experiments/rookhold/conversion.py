"""Reuse the cold engine protocol and check every change against Syzygy."""
from collections import Counter,defaultdict
from hashlib import sha256
import heapq
import json
from pathlib import Path
import sys
import chess.syzygy
import sample
from promotion import HERE,require,digest,load,keys,diagram


def unseen(path,tables):
    reference=load(HERE/'keys.json')
    excluded={bytes.fromhex(k)[:6] for source in (reference,load(HERE/'reserve.json'))
              for k in source['keys']}
    require(digest(path)==reference['streams'][2]['sha256'])
    bins=defaultdict(list)
    raw=path.read_bytes()
    for i in range(0,len(raw),10):
        r=raw[i:i+10]
        if r[:6] in excluded:
            continue
        v=(-int.from_bytes(sha256(b'rookhold-capture'+r).digest(),'big'),r)
        group=bins[keys.group(r)]
        if len(group)<128:
            heapq.heappush(group,v)
        elif v>group[0]:
            heapq.heapreplace(group,v)
    selected=[r for k in sorted(bins) for _,r in sorted(bins[k],reverse=True)]
    require(len(selected)==len({r[:6] for r in selected}-excluded)==768)
    keys.diagram=diagram
    return dict(keys=[r.hex() for r in selected],verified=keys.verify(selected,tables))


def stream(path,tool,out):
    import subprocess as sp
    require(digest(path)==load(HERE/'keys.json')['streams'][2]['sha256'])
    with path.open('rb') as f,out.open('xb') as dest:
        sp.run([tool],stdin=f,stdout=dest,check=True)
    raw=path.read_bytes()
    moves=out.read_bytes()
    require(len(moves)*10==len(raw)*4)
    totals=Counter()
    groups=defaultdict(Counter)
    examples={}
    for i in range(0,len(moves),4):
        j=i//4*10
        row=raw[j:j+10]
        a,b=moves[i:i+2],moves[i+2:i+4]
        target=row[6:8]
        name=keys.group(row)
        score=Counter(n=1,base=int(a==target),candidate=int(b==target),
                      gain=int(a!=target and b==target),loss=int(a==target and b!=target),
                      changes=int(a!=b))
        totals.update(score)
        groups[name].update(score)
        if a!=b and name not in examples:
            p,m,v=diagram(row)
            examples[name]=dict(key=row.hex(),fen=p.fen(),wdl=v,best=p.san(m),
                                before=p.san(chess.Move(*a)),after=p.san(chess.Move(*b)))
    require(totals['n']==2716174)
    return dict(inputs=digest(path),tool=digest(tool),moves=digest(out),
                total=totals,groups=dict(sorted(groups.items())),examples=examples)


def inputs(label):
    source=HERE/(label+'.json')
    def rows():
        for k in load(source)['keys']:
            row=bytes.fromhex(k)
            b,m,v=diagram(row)
            yield k,keys.group(row),b,m,v
    sample.inputs=rows
    sample.SOURCE=digest(source)
    return rows


def compare(tables):
    summary={}
    with chess.syzygy.open_tablebase(str(tables)) as tb:
        for label,prefix,n in [('keys','',2058),('reserve','reserve-',768),('fresh','fresh-',768)]:
            rows=inputs(label)
            base,trial=[load(HERE/(prefix+name+'.json')) for name in ('parent','capture')]
            require(base['engine']==load(HERE/'parent.json')['engine'])
            require(trial['engine']==load(HERE/'capture-cases.json')['engine'])
            require(base['nodes']==trial['nodes']==12000)
            require(base['keys']==trial['keys']==sample.SOURCE)
            counts=Counter()
            changes=[]
            for (key,group,b,m,v),x,y in zip(rows(),base['rows'],trial['rows'],strict=True):
                a=sample.validate(b,x)
                c=sample.validate(b,y)
                counts.update(n=1,parent=int(a==m),capture=int(c==m),gain=int(a!=m and c==m),
                              loss=int(a==m and c!=m),changes=int(a!=c))
                if a!=c:
                    values={}
                    for candidate in b.legal_moves:
                        child=b.copy()
                        child.push(candidate)
                        values[candidate]=-tb.probe_wdl(child)
                    require(values[m]==v==max(values.values()) and list(values.values()).count(v)==1)
                    changes.append(dict(key=key,fen=b.fen(),group=group,best=b.san(m),
                                        before=b.san(a),after=b.san(c),wdl=[values[a],values[c]]))
            require(counts['n']==n)
            summary[label]=dict(total=counts,changes=changes)
    return summary


if __name__=='__main__':
    cmd=sys.argv[1]
    args=list(map(Path,sys.argv[2:]))
    if cmd=='--fresh':
        value=unseen(*args)
    elif cmd=='--emergency':
        value=stream(*args)
    elif cmd=='--audit':
        value=compare(*args)
    elif cmd=='--run':
        inputs(str(args[0]))
        value=sample.run(args[1])
    else:
        raise ValueError(cmd)
    if cmd=='--run':
        print(json.dumps(value,separators=(',',':')))
    else:
        print(json.dumps(value,indent=2))
