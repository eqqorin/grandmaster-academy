"""Keep the failed reliability gate separate from the board and game ledger."""
from pathlib import Path
import json
import sys
import traceback

from schedule import (BOOK, PLAN, SCHEDULE, HERE, LIFTS, inputs, audit, digest, require, load,
                      check_match, record, verify)


def replay(data,reference,dest):
    ids=inputs(reference)
    dest.mkdir()
    # Exercise the unchanged gate in its own directory. Never mark it passed.
    try:
        audit(data,reference,dest/'original')
    except ValueError as exc:
        trace=traceback.extract_tb(exc.__traceback__)
        failures=[t for t in trace if t.name=='audit' and Path(t.filename).resolve()==HERE/'schedule.py']
        require(len(failures)==1 and 'zero_nodes' in failures[0].line and 'zero_depth' in failures[0].line)
        rejected=failures[0].line
    else:
        raise ValueError('Archive no longer reproduces the failed check')
    matches={}
    details={}
    for name,start,pairs,opponent in SCHEDULE:
        ref=opponent==2
        m=check_match(data,dest,BOOK,name,[ids[1],ids[opponent]],start,pairs,
                      None if ref else 12000,150 if ref else None)
        require(sum(m['pair_histogram'])==pairs)
        require(not any(m['missing_depth']+m['missing_nodes']))
        matches[name]=m
        details[name]={key:m[key] for key in ('zero_nodes','zero_depth','candidate_depth_zero')}
    require(matches['escape-external']['zero_nodes']==[2,0] and matches['escape-external']['zero_depth']==[2,0])
    require([(x['round'],x['ply']) for x in matches['escape-external']['candidate_depth_zero']]==[(209,27),(214,34)])
    for tag in ('escape-default','escape-parent'):
        require(not any(matches[tag]['zero_nodes']+matches[tag]['zero_depth']))
    gate=dict(search_reliability_passed=False,eligible_for_release=False,
              gate=digest(HERE/'schedule.py'),failed_check=rejected,details=details)
    record(dest/'reliability.json',gate)
    manifest=dest/'matches.json'
    record(manifest,matches)
    proof=verify(reference,[manifest],[BOOK])
    prior=LIFTS/'series.json'
    series=load(prior)
    require(proof['reference']==series['reference'] and proof['games']==32 and
            series['archive']==dict(games=384,wins=0,draws=2,losses=382))
    record(dest/'verified.json',proof)
    for bucket in (series['archive'],series['builds'][ids[2]]):
        for metric in ('games','wins','draws','losses'):
            bucket[metric]+=proof[metric]
    for k,v in series['archive'].items():
        require(sum(part[k] for part in series['builds'].values())==v)
    series.update(prior=digest(prior),plan=PLAN,current=digest(manifest),
                  internal=matches['escape-default']['pair_histogram'],
                  parent=matches['escape-parent']['pair_histogram'],
                  reliability=digest(dest/'reliability.json'),search_reliability_passed=False)
    record(dest/'series.json',series)
    print('Search reliability FAILED')
    print('Replayed results',series['archive'],series['internal'],series['parent'])


if __name__=='__main__':
    replay(*map(Path,sys.argv[1:]))
