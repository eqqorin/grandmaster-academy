"""Regenerate notation, verify clock settings, offsets, each opening and every result."""
from pathlib import Path
import json,sys
from statistics import median
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parents[1]/'scripts'))
from gauntlet import digest
sys.path.insert(0,str(here.parent/'initiative'))
from audit import record,require
from archive_match import archive
from match_report import report
from verify_reference import verify
from research_openings import exclude, BOOK

book=here/'development.pgn'
def check_inputs(work):
    sibling=[p for p in (work/'sibling').glob('*.pgn') if not p.with_suffix('.jsonl').exists()]
    require(len(sibling)==9)
    prior=exclude([BOOK,here.parent/'twopawns/validation.pgn',here.parent/'conversion/deeper.pgn',
                   here.parent/'conversion/retest.pgn',here.parent/'exchanges/deeper.pgn',
                   here.parent/'kingnet/followup.pgn',here.parent/'kingnet/replication.pgn',
                   *[p for p in here.parent.glob('*/development.pgn') if p!=book], *sibling])
    fresh=exclude([book])
    require(len(fresh)==168 and not fresh & (prior|exclude([here.parent/'initiativeplay/selective.pgn'])))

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
    schedule={}
    for name,n in [('stride',0),('finish',36)]:
        schedule[name+'-parent']=(n,24,None,12000,name,'direct')
        for tag,off,pairs,ms in [('fast',24,4,200),('swift',28,4,200),('long',32,2,500),('deep',34,2,500)]:
            schedule[name+'-'+tag]=(n+off,pairs,ms,None,name,'reference')
    require(sorted(j for start,count,*_ in schedule.values() for j in range(start,start+count))==list(range(72)))
    initial=list(schedule)
    for i in range(6):
        schedule['finish-reserve-'+str(i)]=(72+i*2,2,1000,None,'finish','reference')
    require(sorted(j for start,count,*_ in schedule.values() for j in range(start,start+count))==list(range(84)))
    for tag in sys.argv[3:] or schedule:
        audit(tag,*schedule[tag])
    if not sys.argv[3:]:
        check_inputs(Path(sys.argv[2]))
        files=[here/(tag+'.json') for tag in initial if schedule[tag][-1]=='reference']
        proof=verify(sf,files,[book])
        require(proof['games']==48)
        record(here/'verified.json',proof)
        extra=verify(sf,[here/('finish-reserve-'+str(i)+'.json') for i in range(6)],[book])
        require(extra['games']==24 and extra['reference']==proof['reference'])
        record(here/'reserve-verified.json',extra)
