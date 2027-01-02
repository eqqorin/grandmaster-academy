"""Exploratory, two-sided comparison of paired results. Tied pairs contribute no sign."""
from math import comb
from pathlib import Path
import json

HERE=Path(__file__).resolve().parent


def tally(tag, report):
    rows=[json.loads(r) for r in (HERE/(tag+'.jsonl')).read_text().splitlines()]
    assert rows[-1]['complete'] and len(rows)-2==report['opening_pairs']
    sides=[[0,0,0],[0,0,0]]
    scores=[0]*5
    clean=[0]*5
    for row in rows[1:-1]:
        games=row['games']
        assert sorted(g['white'] for g in games)==[0,1]
        for g in games:
            sides[g['white']][int(2*g['score'])]+=1
        x=int(2*sum(g['score'] for g in games))
        scores[x]+=1
        if all(n and dep for g in games for n,dep in g['search']):
            clean[x]+=1
    assert scores==report['pair_histogram']
    assert sum(i*v for i,v in enumerate(scores))==2*report['wins']+report['draws']
    losses=scores[0]+scores[1]
    wins=scores[3]+scores[4]
    n=wins+losses
    sign=min(1,2*sum(comb(n,k) for k in range(min(wins,losses)+1))/2**n)
    return dict(won=wins,drawn=scores[2],lost=losses,sign_two_sided=sign,
                total_points=(2*report['wins']+report['draws'])/2,
                played_both_colors=sides,all_pairs=scores,fully_searched_pairs=clean)


if __name__=='__main__':
    manifest=json.loads((HERE/'matches.json').read_text())
    print(json.dumps({k:tally(k,v) for k,v in manifest.items()},indent=2))
