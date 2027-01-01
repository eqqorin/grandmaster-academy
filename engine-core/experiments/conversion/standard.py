"""Check the two normal start games independently of the fixed opening suite."""
from collections import Counter
import chess
import sys
import json
from start import require, here, digest
from archive_match import replay
sys.path.insert(0,str(here.parent/'initiative'))
from audit import record
hashes=json.loads((here/"builds.json").read_text())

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


settings=json.loads((here.parent/'initiative/verified.json').read_text())['reference']
path=here/'start.jsonl'
entries=list(map(json.loads,path.read_text().splitlines()))
ids=[hashes['history'],hashes['reference']]
require(len(entries)==2)
records=[]
games=[]
for i,row in enumerate(entries):
    g=row['game']
    require(row['reference']==settings and row['ms']==1000 and row['hashes']==ids)
    require(row['engines'][0].startswith('gma-engine-') and g['white']==i)
    h=dict(engine_sha256=ids,ms=1000,nodes=None,full_reference=True,jobs=1)
    p=replay(h,dict(index=i,**row),g,chess.Board())
    require(p.count('[OpeningPlies "16"]')==1)
    records.append(p.replace('[OpeningPlies "16"]','[OpeningPlies "0"]'))
    games.append(g)
pgn=here/'start.pgn'
record(pgn,'\n\n'.join(records)+'\n')
results=Counter(g['score'] for g in games)
record(here/'standard.json',dict(log_sha256=digest(path),pgn_sha256=digest(pgn),wins=results[1],
                                draws=results[0.5],losses=results[0],clocks=clock(games)))
