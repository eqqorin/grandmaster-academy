"""Finish the ledger after the registered runner's top-level pair-count error.

Keep run.py, the pinned match files and every individual board result intact.
The reference verifier stores pair counts inside each match record.
"""
from pathlib import Path
import sys
from run import HERE, OLD, audit, validate, load, record, digest, require, check_log, timings


def finish(data,ref,dest):
    validate(ref)
    current=load(dest/'matches.json')
    proof=load(dest/'verified.json')
    recent=load(dest/'series.json')
    base=load(OLD/'cumulative.json')
    require(recent['current']==digest(dest/'matches.json'))
    require(recent['prior']==digest(OLD/'series.json') and recent['plan']==digest(HERE/'MATCH.md'))
    require(len(proof['matches'])==1)
    external=current['storm-external']
    entry=proof['matches'][0]
    require(entry['pairs']==external['opening_pairs']==12 and proof['games']==2*entry['pairs'])
    require(entry['pgn_sha256']==external['pgn_sha256'])
    require(all(recent['archive'][key]==base['games'][key]+proof[key] for key in base['games']))
    for label,item in current.items():
        for ext,key in [('pgn','pgn_sha256'),('jsonl','log_sha256')]:
            name=label+'.'+ext
            require(item[key]==digest(data/name)==digest(dest/name))
    moves=[[],[]]
    zeros=[]
    check_log(data/'storm-external.jsonl',external,moves,zeros)
    now=[timings(x) for x in moves]
    keys=('moves','no_search','no_search_at_least_double','at_least_double')
    logged=[{k:a[k]+b[k] for k in keys} for a,b in zip(base['logged'],now,strict=True)]
    result=dict(games=recent['archive'],paired_openings=base['paired_openings']+entry['pairs'],
                timing=now,logged=logged,logged_games=base['logged_games']+proof['games'],
                zero=base['zero']+zeros,previous=digest(OLD/'cumulative.json'),
                replay=digest(dest/'verified.json'))
    require(result['paired_openings']*2==recent['archive']['games'])
    record(dest/'cumulative.json',result)
    print(recent['archive'],recent['failures'])
    if not recent['search_reliability_passed']:
        raise SystemExit(2)


if __name__=='__main__':
    op=sys.argv[1]
    args=list(map(Path,sys.argv[2:]))
    if op=='--audit':
        try:
            audit(*args)
        except KeyError as exc:
            if exc.args!=('pairs',):
                raise
            finish(*args)
    elif op=='--finish':
        finish(*args)
    else:
        raise ValueError(op)
