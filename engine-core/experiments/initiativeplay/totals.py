"""Publish non-overlapping counts while keeping post-selection studies separate."""
from collections import Counter
import sys,json
from pathlib import Path
import analyze as a
from verify import require
here=a.here
work=Path(sys.argv[1])
saved=a.read('summary.json')
proof=a.read('select-proof.json')
sid=a.read('select-ids.json')
new=a.read('select-bank.json')
base=a.read('../diagnosis/direct-bank.json')
require(new['binary']==sid['select'] and new['bank']==base['bank'] and new['positions']==base['positions']==1279)
require(new['requested_nodes']==base['requested_nodes']==10000)
hits=set(new['hits'])
old=set(base['hits'])
require(len(hits)==new['correct'])
stats=dict(total=len(hits),gained=sorted(hits-old),lost=sorted(old-hits))
extra=a.group(['selective-'+x for x in 'abcd'],work)
selected=a.group(['selective-retry'],work)
keys=['wins','draws','losses']
def combine(rows):
    result={k:sum(r[k] for r in rows) for k in keys}
    return dict(games=sum(result.values()),**result)
for label,r in [('fresh',extra),('round160',selected)]:
    require(all(proof[label][k]==r[k] for k in ['games',*keys]) and r['hashes']==[sid['select'],a.ids['reference']])
groups=dict(initial_and_balanced=combine([*saved['paired'].values(),saved['initial']]),
            additional_fresh=combine([extra]),historical_openings=combine(list(saved['rematches'].values())),
            repeated_draw_opening=combine([*saved['round160'].values(),selected]),
            historical_continuations=combine(list(a.read('diagnostic.json').values())),
            move41_continuations=combine(list(a.read('finish.json').values())))
require([r['games'] for r in groups.values()]==[130,8,18,10,8,4])
counts=dict(controls=sum(r['games'] for r in saved['controls'].values()),
            fresh=combine([groups['initial_and_balanced'],groups['additional_fresh']]),
            targeted=combine([groups['historical_openings'],groups['repeated_draw_opening']]),
            diagnostic=combine([groups['historical_continuations'],groups['move41_continuations']]))
require(counts['controls']==192)
moves=set()
samples=Counter()
timing=[]
for log in sorted(here.glob('*.jsonl')):
    if log.stem=='defenses':continue
    raw=a.stream(log.name)
    if 'game' in raw[0]:
        history='' if log.stem=='start' else a.read('finish.json' if '1000' in log.stem else 'diagnostic.json')[log.stem]['history']
        all_games=[(history,row['game']) for row in raw]
    else:
        all_games=[(r['opening'],g) for r in raw[1:-1] for g in r['games']]
    for opening,g in all_games:
        key=(opening+' '+g['moves']).strip()
        moves.add(key)
        samples['games']+=1
        samples['all_plies']+=len(key.split())
        samples['engine_plies']+=len(g['search'])
        if not ('parent' in log.stem or 'clock' in log.stem or 'continue' in log.stem or
                log.stem.startswith(('retry-','round-')) or log.stem=='selective-retry'):
            for i,(n,d) in enumerate(g['search']):
                if n==0 or d==0:
                    side=g['white']^(i%2)
                    timing.append(dict(series=log.stem,white=g['white'],ply=len(opening.split())+i+1,
                                       side=side,nodes=n,depth=d,ms=g['elapsed_ms'][side][i//2]))
require(samples['games']==370)
samples['distinct_full_lines']=len(moves)
print(json.dumps(dict(counts=counts,groups=groups,replay=samples,fresh_incomplete_searches=timing,
                      selective_tactics=stats,selective_new=extra,selective_retest=selected),indent=2))
