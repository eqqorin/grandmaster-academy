"""Measure wall-clock variation. Engine-reported nodes are meaningful within a binary."""
from pathlib import Path
import sys
import json
from statistics import median
from common import HERE,load,require,digest


def timing(folder):
    tag=folder.name+'-external'
    entry=load(folder/'matches.json')[tag]
    path=folder/(tag+'.jsonl')
    require(digest(path)==entry['log_sha256'])
    header,*pairs,final=map(json.loads,path.read_text().splitlines())
    require(final['complete'] and len(pairs)==header['pairs']==12)
    require(header['ms']==150 and header['full_reference'] and header['jobs']==1)
    require(header['engine_sha256']==entry['hashes'])
    report=[]
    for side in (0,1):
        initial=[]
        all_moves=[]
        for pair in pairs:
            require(len(pair['games'])==2)
            for game in pair['games']:
                times=game['elapsed_ms'][side]
                offset=game['white']^side
                sample=game['search'][offset::2]
                turns=[(n,d,t) for (n,d),t in zip(sample,times,strict=True)]
                initial+=turns[:10]
                all_moves+=turns
        def stats(rows):
            return dict(moves=len(rows),nodes=median(n for n,_,_ in rows),
                        depth=median(d for _,d,_ in rows),
                        elapsed_ms=round(median(ms for _,_,ms in rows),3),
                        at_least_double=sum(t>=300 for _,_,t in rows),
                        no_search=sum(not (n and d) for n,d,_ in rows))
        report.append(dict(hash=header['engine_sha256'][side],first_ten=stats(initial),
                           whole=stats(all_moves)))
    return report


if __name__=='__main__':
    old,new=timing(HERE.parent/'rookhold'),timing(HERE)
    require(old[1]['hash']==new[1]['hash'] and old[0]['hash']!=new[0]['hash'])
    data=dict(draw_rule=old,capture_rule=new)
    if sys.argv[1:]==['--audit']:
        require(data==load(HERE/'timing.json'))
    print(json.dumps(data,indent=2))
