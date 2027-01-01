"""Cross-check search phases with UCI depth, budget and driver latency for every decision."""
import json
import math
from pathlib import Path
from statistics import median
import sys

from examples import HERE, require, digest


def summarize(rows):
    def stats(xs):
        return [median(xs),sorted(xs)[math.ceil(len(xs)*.95)-1],max(xs)] if xs else None
    return dict(n=len(rows), dispatch=stats([v[0] for v in rows]), entry=stats([v[1] for v in rows]),
                table=stats([v[3] for v in rows]), ready=stats([sum(v[1:5]) for v in rows]),
                first_completed=stats([v[1]+v[5] for v in rows if v[5]]),
                end=stats([v[-1] for v in rows]), zero_depth=sum(not v[5] for v in rows))


def audit(path):
    header,*pairs,final=[json.loads(line) for line in path.read_text().splitlines()]
    require(header['ms']==150 and final['complete'] and len(pairs)==12)
    initial, subsequent, events, times=[],[],[],[]
    for pair in pairs:
        require(len(pair['games'])==2)
        for g in pair['games']:
            clocks=g['elapsed_ms'][0]
            search=g['search'][g['white']::2]
            for i, (t,latency,(nodes,depth)) in enumerate(zip(g['stages'],clocks,search,strict=True)):
                dispatch,entry,b,table,root,first,remaining,end=t
                require(min(t)>=0 and dispatch<=entry<=end<=latency*1e6+5001)
                require(entry+b+table+root <= end+3)
                require(max(0,150-entry//1000000)<=remaining<=max(0,150-dispatch//1000000))
                require((depth>0)==(first>0))
                if first:
                    require(b+table+root<=first+3 and entry+first<=end+3)
                (initial if i==0 else subsequent).append(t)
                times.append(t)
                if not nodes or not depth or latency>=300:
                    ply=len(pair['opening'].split())+1+g['white']+2*i
                    events.append(dict(round=pair['index']+1,white=g['white'],ply=ply,
                                       nodes=nodes,depth=depth,observed_ms=latency,stages=t))
    require(len(initial)==24)
    return dict(source=digest(path),unit='ns',columns=['median','p95','max'],first_turn=summarize(initial),
                later=summarize(subsequent),all=summarize(times),events=events)


if __name__=='__main__':
    print(json.dumps(audit(Path(sys.argv[1])/'quietpairs-external.jsonl'),indent=2))
