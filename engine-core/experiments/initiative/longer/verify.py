"""Replay both longer pairs, using the regular book verifier for the second pair."""
from pathlib import Path
import chess
import sys
import json
from start import require, here, digest
from archive_match import archive, replay
from match_report import report
from verify_reference import verify
from collections import Counter
from statistics import median

book=here.parents[1]/'rookrace/development.pgn'
hashes=json.loads((here.parent/'builds.json').read_text())
settings=json.loads((here.parent/'verified.json').read_text())['reference']

def save(name, item):
    p=here/name
    if not isinstance(item,str):
        item=json.dumps(item, indent=2)+'\n'
    if p.exists():
        require(p.read_text()==item)
    else:
        with p.open('x') as out:
            out.write(item)
    return p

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

def starting_pair():
    path=here/'start.jsonl'
    entries=list(map(json.loads,path.read_text().splitlines()))
    ids=[hashes['release'],hashes['reference']]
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
    pgn=save('start.pgn','\n\n'.join(records)+'\n')
    results=Counter(g['score'] for g in games)
    return dict(log_sha256=digest(path),pgn_sha256=digest(pgn),wins=results[1],draws=results[0.5],
                losses=results[0],clocks=clock(games))

def book_pair(sf):
    path=here/'longer.jsonl'
    result=report(path,book)
    require(result['hashes']==[hashes['release'],hashes['reference']])
    require(result['opening_pairs']==1 and result['offset']==112 and result['requested_ms']==500)
    pgn=save('longer.pgn',archive(path,book))
    result.update(pgn_sha256=digest(pgn),log_sha256=digest(path))
    manifest=save('matches.json',{'longer':result})
    proof=verify(sf,[manifest],[book])
    require(proof['reference']==settings and proof['games']==2)
    proof['clocks']=clock(json.loads(path.read_text().splitlines()[1])['games'])
    return proof

if __name__=='__main__':
    sf=Path(sys.argv[1])
    require(digest(sf)==hashes['reference'])
    save('verified.json',dict(start=starting_pair(),longer=book_pair(sf)))
