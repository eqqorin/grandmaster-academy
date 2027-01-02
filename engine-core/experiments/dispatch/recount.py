"""Cross-check both generations of per-move logs, prior PGNs and the latest ledger."""
from pathlib import Path
import json
import sys

from prepare import HERE, digest, require
OLD=HERE.parent/'escapes'
sys.path.insert(0,str(OLD))
from archive import check_log, recount, load, timings, check_match
from future import audit as book_audit


def add(ref):
    old=json.loads(json.dumps(recount(ref)))  # canonical JSON keys for integer time budgets
    require(old==load(OLD/'archive.json'))
    require(book_audit(OLD)==load(OLD/'book-check.json'))
    series=load(HERE/'series.json')
    m=load(HERE/'matches.json')['dispatch-external']
    p=HERE/'dispatch-external.pgn'
    proof=check_match(p,m,OLD/'development.pgn',digest(ref),series['reference'])
    require(proof==load(HERE/'verified.json')['matches'][0])
    require(m['offset']==0 and m['opening_pairs']==proof['pairs']==12)
    require(all(digest(p)!=f['pgn_sha256'] for f in old['reports']))
    totals=old['games'].copy()
    for k in totals:
        totals[k]+=load(HERE/'verified.json')[k]
    require(totals==series['archive'] and totals['games']==440)
    moves=[[],[]]
    zeros=[]
    check_log(p.with_suffix('.jsonl'),m,moves,zeros)
    now=[timings(x) for x in moves]
    for name,report in load(HERE/'matches.json').items():
        require(sum(report['pair_histogram'])==report['opening_pairs'])
        require(report['pgn_sha256']==digest(HERE/(name+'.pgn')))
        require(report['log_sha256']==digest(HERE/(name+'.jsonl')))
    require(bool(zeros)==any(f['tag']=='dispatch-external' for f in series['failures']))
    keys=('moves','no_search','no_search_at_least_double','at_least_double')
    logged=[{k:a[k]+b[k] for k in keys} for a,b in zip(old['timing'],now,strict=True)]
    return dict(games=totals,paired_openings=old['openings']+proof['pairs'],timing=now,
                logged=logged,logged_games=old['games_with_logs']+24,zero=old['zero']+zeros,
                previous=digest(OLD/'archive.json'),replay=digest(HERE/'verified.json'))


if __name__=='__main__':
    print(json.dumps(add(Path(sys.argv[1])),indent=2))
