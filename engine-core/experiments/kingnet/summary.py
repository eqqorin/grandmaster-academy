"""Reconcile the archived matches, website replays and acceptance criteria."""
from pathlib import Path
import sys,json,math
here=Path(__file__).resolve().parent
work=Path(sys.argv[1])
def read(p):return json.loads(p.read_text())
tags=['net-'+name for name in ['parent','clock','replication','external','longer']]+['lite-'+name for name in ['parent','clock','external','longer']]
total=0
plies=0
scores={}
for tag in tags:
    counts=read(work/(tag+'-replay.json'))[tag]
    m=read(here/(tag+'.json'))[tag]
    assert counts['games']==2*m['opening_pairs']
    assert all(counts[k]==m[k] for k in ['wins','draws','losses'])
    assert sum(counts[k] for k in ['wins','draws','losses'])==counts['games']
    assert not any(m['missing_depth']+m['missing_nodes'])
    scores[tag]=counts
    total+=counts['games']
    plies+=counts['plies']
ref=read(here/'verified.json')
normal=read(here/'standard.json')
starts=[json.loads(l)['game'] for l in (here/'start.jsonl').read_text().splitlines()]
assert len(starts)==2 and ref['games']==48 and total==744
scores['start']=dict(games=2,plies=sum(len(g['search']) for g in starts),
                    **{k:normal[k] for k in ('wins','draws','losses')})
sf={k:ref[k]+normal[k] for k in ('wins','draws','losses')}
assert sum(sf.values())==50
rep=read(here/'analysis.json')['pairs']['net-replication']
gate=(rep['one_sided_hoeffding_lower']>.5)
assert gate==(rep['points']>=226) and rep['pairs']==192
print(json.dumps(dict(total_games=total+2,plies_including_openings=plies+scores['start']['plies'],
                      stockfish=sf,replication_fixed_nodes_passed=gate,replays=scores),indent=2))
