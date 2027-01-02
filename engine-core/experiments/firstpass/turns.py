"""Describe depth and time for the opening decisions without treating search nodes as puzzles."""
import json
from pathlib import Path
from statistics import median
from prepare import HERE, digest, require


def summary(values):
    return dict(n=len(values),low=min(values),median=median(values),high=max(values))


def extract():
    source=HERE/'firstpass-external.jsonl'
    frozen=json.loads((HERE/'matches.json').read_text())['firstpass-external']
    require(digest(source)==frozen['log_sha256'])
    header,*pairs,end=[json.loads(line) for line in source.read_text().splitlines()]
    require(header['pairs']==len(pairs)==12 and end['complete'] and header['ms']==150)
    counts=[[],[]]
    initial=[[],[]]
    slow=[]
    for r in pairs:
        for g in r['games']:
            for j,(n,d) in enumerate(g['search']):
                side=g['white']^(j%2)
                counts[side].append((n,d))
                if j<20:
                    initial[side].append((n,d))
                elapsed=g['elapsed_ms'][side][j//2]
                if side==0 and elapsed>=2*header['ms']:
                    outside=elapsed-g['stages'][j//2][-1]/1e6
                    slow.append(round(outside,4))
    require([len(x) for x in counts]==frozen['turns'] and [len(x) for x in initial]==[240,240])
    require(len(slow)==frozen['at_least_twice_requested_time'][0])
    def stats(pairs):
        n,d=zip(*pairs)
        return dict(depth=summary(d),nodes=summary(n),sum_nodes=sum(n))
    return dict(log=digest(source),order=frozen['engines'],all=list(map(stats,counts)),
                first_ten=list(map(stats,initial)),outside_ms_slow=summary(slow) if slow else None)


if __name__=='__main__':
    print(json.dumps(extract(),indent=2))
