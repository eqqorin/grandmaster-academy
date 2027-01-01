from start import require
from statistics import median

def clock(games):
    turns=[[],[]]
    elapsed=[[],[]]
    for g in games:
        moves=g['moves'].split()
        require(len(moves)==len(g['search']))
        for i in (0,1):
            searches=g['search'][i^g['white']::2]
            require(len(searches)==len(g['elapsed_ms'][i]))
            require(all(n is not None and d is not None for n,d in searches))
            require([sum(val) for val in zip(*searches)]==[g['nodes'][i],g['depth'][i]])
            turns[i]+=searches
            elapsed[i]+=g['elapsed_ms'][i]
    return [dict(turns=len(t),median_ms=round(median(e),2),max_ms=max(e),
                 median_depth=median(d for n,d in t),zero_depth=sum(d==0 for n,d in t))
            for t,e in zip(turns,elapsed)]
