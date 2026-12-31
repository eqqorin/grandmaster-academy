"""Summarize the first ten post-opening moves per side, before very long mating PVs."""
from hashlib import sha256
import json
from pathlib import Path
from statistics import median

HERE = Path(__file__).resolve().parent
SOURCE = [
    ('threats','protected'), ('passers','passers'), ('quiescence','horizon'),
    ('continuation','context'), ('continuation/second','return'),
    ('continuation/combined','both'), ('races','race'), ('scouts','scout'),
]


def collect(directory, name):
    tag = name+'-external'
    meta = json.loads((directory/'matches.json').read_text())[tag]
    raw = (directory/(tag+'.jsonl')).read_bytes()
    if (sha256(raw).hexdigest()!=meta['log_sha256'] or not meta['complete'] or meta['requested_ms']!=150 or
            meta['reference']['settings']!={'Threads':1,'Skill Level':20,'UCI_LimitStrength':False}
            or meta['reference']['ponder']):
        raise ValueError(tag)
    header, *pairs, end = map(json.loads,raw.splitlines())
    if not end['complete'] or len(pairs)!=meta['opening_pairs'] or header['engine_sha256']!=meta['hashes']:
        raise ValueError('Missing pairs or unexpected builds')
    sides = [[],[]]
    for pair in pairs:
        if sorted(g['white'] for g in pair['games'])!=[0,1]:
            raise ValueError('Bad colors')
        for g in pair['games']:
            # Include only complete two-ply blocks. Some games might be shorter.
            for i,(nodes,depth) in enumerate(g['search'][:2*min(10,len(g['search'])//2)]):
                k = g['white'] ^ (i%2)
                sides[k].append((nodes,depth,g['elapsed_ms'][k][i//2]))
    data = []
    for values in sides:
        n,d,t = zip(*values)
        data.append(dict(turns=len(n),zero_depth=d.count(0),median_nodes=median(n),
                         median_depth=median(d),median_ms=median(t),at_least_300ms=sum(x>=300 for x in t)))
    return dict(match=tag,log=meta['log_sha256'],engines=meta['hashes'],games=2*len(pairs),stats=data)


if __name__=='__main__':
    print(json.dumps([collect(HERE.parent/path,stem) for path,stem in SOURCE],indent=2))
