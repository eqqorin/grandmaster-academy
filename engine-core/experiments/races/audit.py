"""Cross-check recorded results and opening disjointness without an engine."""
from collections import Counter
from pathlib import Path
import json

from study import BOOK, PRIOR, ROOT, digest, exclude, load


def audit():
    other = ROOT.parent / 'continuation'
    current = ROOT / 'development.pgn'
    future = other / 'development.pgn'
    sets = [exclude(paths) for paths in ([BOOK,*PRIOR], [current], [future])]
    if (len(sets[1])!=64 or len(sets[2])!=512 or
            sum(map(len,sets)) != len(set().union(*sets))):
        raise ValueError('Opening overlap')
    totals = Counter()
    by_hash = {}
    pgms = set()
    archives = [
        other / 'second/original-host.json', other / 'verified.json',
        other / 'combined/verified.json', ROOT / 'verified.json',
    ]
    ref = load(archives[0])['reference']
    for report in archives:
        info = load(report)
        values = Counter()
        for row in info['matches']:
            key = row['pgn_sha256']
            if key in pgms or len(row['wins']) + row['draws'] + row['losses'] != row['pairs']*2:
                raise ValueError(key)
            pgms.add(key)
            values.update(games=row['pairs']*2, wins=len(row['wins']), draws=row['draws'], losses=row['losses'])
        if info['reference'] != ref or any(values[k]!=info[k] for k in values):
            raise ValueError(report)
        by_hash.setdefault(info['sha256'], Counter()).update(values)
        totals.update(values)
    scores = []
    data = load(ROOT/'positions.json')
    for t in data['tests']:
        c = Counter(t['win']) + Counter(t['draw'])
        if sum(c.values())!=t['positions'] or t['positions']-c['YY']!=len(t['misses']):
            raise ValueError('Endgame totals')
        scores.append(dict(source=t['source'],budget=t['budget'],n=t['positions'],
                           default=c['YY']+c['YN'],trial=c['YY']+c['NY'],gains=c['NY'],losses=c['YN']))
    reviews = load(ROOT/'tactics.json')
    match = load(ROOT/'matches.json')['race-external']
    if reviews['source']!=match['pgn_sha256'] or reviews['turns']!=match['turns'][0]:
        raise ValueError('Tactical source')
    rows = reviews['records']
    turns = [t for r in rows for t in r['turns']]
    if (len(rows)!=16 or len(turns)!=32 or any(t['win'] or t['safe'] for t in turns)
            or any(r['escapes'] for r in rows) or data['fresh']!=1024):
        raise ValueError('Recheck findings')
    return dict(reference=ref,builds=by_hash,archive=totals,distinct_sources=len(pgms),
                books=[digest(current),digest(future)],disjoint=list(map(len,sets)),
                exercises=13918650+data['fresh'],scores=scores,turns=reviews['turns'])


if __name__=='__main__':
    print(json.dumps(audit(),indent=2))
