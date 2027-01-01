"""Regenerate notation, verify clock settings, offsets, each opening and every result."""
from pathlib import Path
import json,sys
from statistics import median
from start import digest, require, here
sys.path.insert(0,str(here.parent/'initiative'))
from audit import record
from archive_match import archive
from match_report import report
from verify_reference import verify
from research_openings import exclude, BOOK

book=here/'development.pgn'
def check_inputs():
    prior=exclude([BOOK,here.parent/'twopawns/validation.pgn',here.parent/'conversion/deeper.pgn',
                   here.parent/'conversion/retest.pgn',here.parent/'exchanges/deeper.pgn',
                   *[p for p in here.parent.glob('*/development.pgn') if p!=book]])
    fresh=exclude([book])
    require(len(fresh)==200 and not (fresh & prior))

def audit(tag,offset,pairs,clock,limit,candidate,opponent):
    log=here/(tag+'.jsonl')
    pgn=log.with_suffix('.pgn')
    d=report(log,book)
    require(d['hashes']==[ids[candidate],ids[opponent]] and d['nodes_per_move']==limit)
    require(d['offset']==offset and d['opening_pairs']==pairs and d['requested_ms']==clock)
    require(not any(d['missing_nodes']+d['missing_depth']))
    record(pgn,archive(log,book))
    rows=list(map(json.loads,log.read_text().splitlines()))[1:-1]
    data=[[],[]]
    elapsed=[[],[]]
    for row in rows:
        for g in row['games']:
            for i,(n,dep) in enumerate(g['search']):
                data[i%2^g['white']].append((n,dep))
            for i in range(2):
                elapsed[i]+=g['elapsed_ms'][i]
    d.update(log_sha256=digest(log),pgn_sha256=digest(pgn),turns=list(map(len,data)),
             zero_nodes=[sum(n==0 for n,_ in a) for a in data],
             median_depth=[median(v for n,v in a) for a in data],
             median_nodes=[median(n for n,v in a) for a in data],
             over_two_budgets=[sum(t>=clock*2 for t in e) for e in elapsed] if clock else None)
    record(here/(tag+'.json'),{tag:d})
    print(tag,d['wins'],d['draws'],d['losses'],d['median_depth'],d['median_elapsed_ms'],d['zero_depth'],flush=True)

if __name__=='__main__':
    sf=Path(sys.argv[1])
    ids=json.loads((here/'builds.json').read_text())
    require(digest(sf)==ids['reference'] and digest(book)==ids['suite'])
    schedule={f'clock-{i}-{ms}':(i,1,ms,None,'direct','reference') for i in range(4) for ms in [150,1000]}
    if 'speed' in ids:
        schedule.update({'speed-parent':(36,16,None,12000,'speed','direct'),
            'speed-external':(52,8,150,None,'speed','reference'),
            'speed-longer':(60,4,500,None,'speed','reference')})
    for tag in sys.argv[2:] or schedule:
        audit(tag,*schedule[tag])
    if not sys.argv[2:]:
        check_inputs()
        proof=verify(sf,[here/(tag+'.json') for tag in schedule],[book])
        require(proof['games']==sum(v[1]*2 for v in schedule.values() if v[2]))
        record(here/'verified.json',proof)
