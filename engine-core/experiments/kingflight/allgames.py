"""Aggregate full-strength reference games without conflating controls or clock groups."""
from results import read,stream,totals
from timecheck import games
from collections import Counter
from statistics import median
import json
primary=read('results.json')
assert read('clocks.json')['scores']==primary['overall_reference']
longer=read('longer/guard-standard.json')
trial=read('tempo/tempo-standard.json')
trialbank=read('tempo-bank.json')
parent=read('guard-bank.json')
assert trialbank['binary']==read('tempo/builds.json')['tempo']
assert parent['bank']==trialbank['bank'] and parent['requested_nodes']==trialbank['requested_nodes']
old,new=[set(x['hits']) for x in [parent,trialbank]]
groups={
    '369':primary['direct']['reference'],
    '370':totals([primary['release_games'],longer]),
    'king':primary['king']['reference'],
    'reply':primary['reply']['reference'],
    'tempo':totals([trial]),
}
out=dict(primary_150=primary['overall_reference'],supplement_4=totals([longer,trial]),by_engine=groups)
out['total']=totals(groups.values())
assert out['total']==totals([out['primary_150'],out['supplement_4']]) and sum(out['total'].values())==154
data=list(games())
for tag in ('longer/guard','tempo/tempo'):
    for i,row in enumerate(stream(tag+'-start.jsonl')):
        data.append((tag+'-start',i,row['ms'],[],row['game']))
assert len(data)==154
clock={}
for ms in (200,500,1000,3000):
    at=[g for _,_,t,_,g in data if t==ms]
    scores=Counter(g['score'] for g in at)
    times=[]
    for side in (0,1):
        searches=[r for g in at for r in g['search'][side^g['white']::2]]
        elapsed=[t for g in at for t in g['elapsed_ms'][side]]
        assert len(elapsed)==len(searches)
        times.append(dict(turns=len(elapsed),median_elapsed_ms=round(median(elapsed),2),
                          median_depth=median(d for n,d in searches),median_nodes=median(n for n,d in searches),
                          zero_depth=sum(d==0 for n,d in searches),over_double=sum(t>=2*ms for t in elapsed)))
    clock[ms]=dict(wins=scores[1],draws=scores[.5],losses=scores[0],timing=times)
assert totals(clock.values())==out['total']
out['by_clock']=clock
starts=[g for _,_,_,opening,g in data if not opening]
assert len(starts)==10
out['from_move_one']=dict(wins=sum(g['score']==1 for g in starts),draws=sum(g['score']==.5 for g in starts),
                          losses=sum(g['score']==0 for g in starts))
out['tempo_puzzles']=dict(hits=len(new),gained=sorted(new-old),lost=sorted(old-new))
print(json.dumps(out,indent=2))
