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
def check_inputs():
    prior=exclude([BOOK,here.parent/'twopawns/validation.pgn',here.parent/'conversion/deeper.pgn',
                   here.parent/'conversion/retest.pgn',here.parent/'exchanges/deeper.pgn',
                   *[p for p in here.parent.glob('*/development.pgn') if p!=book]])
    fresh=exclude([book])
    require(len(fresh)==256 and not (fresh & prior))
    extra=exclude([here/'followup.pgn'])
    require(len(extra)==168 and not (extra & (fresh|prior)))
    confirmations=exclude([here/'replication.pgn'])
    require(len(confirmations)==384 and not (confirmations & (prior|fresh|extra)))

def audit(tag,offset,pairs,clock,limit,candidate,opponent):
    book=here/('development.pgn' if candidate=='net' else 'followup.pgn')
    if tag=='net-replication':
        book=here/'replication.pgn'
        require(digest(book)==ids['replication'])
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
    require(digest(here/'followup.pgn')==ids['followup'])
    schedule={
        'net-replication':(0,192,None,12000,'net','direct'),
        'net-parent':(32,48,None,12000,'net','direct'),
        'net-clock':(92,36,60,None,'net','direct'),
        'net-external':(80,8,150,None,'net','reference'),
        'net-longer':(88,4,350,None,'net','reference'),
        'lite-parent':(0,48,None,12000,'lite','direct'),
        'lite-clock':(60,24,50,None,'lite','direct'),
        'lite-external':(48,8,150,None,'lite','reference'),
        'lite-longer':(56,4,350,None,'lite','reference')}
    for tag in sys.argv[2:] or schedule:
        audit(tag,*schedule[tag])
    if not sys.argv[2:]:
        check_inputs()
        files=[here/(tag+'.json') for tag,v in schedule.items() if v[-1]=='reference']
        proof=verify(sf,files,[book,here/'followup.pgn'])
        require(proof['games']==48)
        record(here/'verified.json',proof)
