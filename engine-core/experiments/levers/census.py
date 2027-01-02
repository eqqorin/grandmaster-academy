"""Continue the audited count without counting puzzle replays or game openings twice."""
import json
from pathlib import Path
import sys

HERE=Path(__file__).resolve().parent
OLD=HERE.parent/'dispatch'
BOOK=HERE.parent/'escapes/development.pgn'
sys.path.insert(0,str(OLD))
from recount import add, check_match, digest, load, require, check_log, timings


def recount(ref):
    prev=json.loads(json.dumps(add(ref)))
    require(prev==load(OLD/'cumulative.json') and prev['paired_openings']==220)
    series=load(HERE/'series.json')
    require(series['prior']==digest(OLD/'series.json') and series['next_offset']==88)
    require(series['current']==digest(HERE/'matches.json'))
    matches=load(HERE/'matches.json')
    m=matches['levers-external']
    p=HERE/'levers-external.pgn'
    proof=check_match(p,m,BOOK,digest(ref),series['reference'])
    require(proof==load(HERE/'verified.json')['matches'][0])
    require(m['offset']==36 and m['opening_pairs']==proof['pairs']==12)
    totals=prev['games'].copy()
    for k in totals:
        totals[k]+=load(HERE/'verified.json')[k]
    require(totals==series['archive'] and totals['games']==464)
    moves=[[],[]]
    zeros=[]
    check_log(p.with_suffix('.jsonl'),m,moves,zeros)
    now=[timings(x) for x in moves]
    for name,report in matches.items():
        require(sum(report['pair_histogram'])==report['opening_pairs'])
        require(report['pgn_sha256']==digest(HERE/(name+'.pgn')))
        require(report['log_sha256']==digest(HERE/(name+'.jsonl')))
    require(bool(zeros)==any(f['tag']=='levers-external' for f in series['failures']))
    keys=('moves','no_search','no_search_at_least_double','at_least_double')
    logged=[{k:a[k]+b[k] for k in keys} for a,b in zip(prev['logged'],now,strict=True)]
    return dict(games=totals,paired_openings=prev['paired_openings']+proof['pairs'],timing=now,
                logged=logged,logged_games=prev['logged_games']+24,zero=prev['zero']+zeros,
                previous=digest(OLD/'cumulative.json'),replay=digest(HERE/'verified.json'))


if __name__=='__main__':
    print(json.dumps(recount(Path(sys.argv[1])),indent=2))
