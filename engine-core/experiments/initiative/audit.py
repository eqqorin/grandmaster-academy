"""Rebuild the four pair records from raw logs and verify every reference game."""
from pathlib import Path
import json
import sys

here = Path(__file__).resolve().parent
book = here.parent / 'rookrace/development.pgn'
sys.path.insert(0, str(here.parents[1] / 'scripts'))
from archive_match import archive
from gauntlet import digest
from match_report import report
from verify_reference import verify

def require(ok):
    if not ok:
        raise ValueError('Mismatch in schedule, build, log or replay')

def record(path, value):
    if not isinstance(value, str):
        value=json.dumps(value, indent=2, allow_nan=False)+'\n'
    if path.exists():
        require(path.read_text()==value)
    else:
        with path.open('x') as out:
            out.write(value)

def main(reference):
    prior = here.parent / 'quietpairs'
    previous = json.loads((prior/'series.json').read_text())
    require(previous['next_offset']==56 and digest(reference)==json.loads((prior/'verified.json').read_text())['sha256'])
    require(digest(book)==json.loads((prior/'screen.json').read_text())['book'])
    hashes=json.loads((here/'builds.json').read_text())
    matches={}
    for name,offset,pairs,nodes in [('initiative-parent',56,32,24000), ('initiative-external',88,8,None),
                                    ('release-parent',96,12,12000), ('release-external',108,4,None)]:
        path=here/(name+'.jsonl')
        details=report(path,book)
        candidate, opponent=name.split('-')
        ids=[hashes[candidate], digest(reference) if not nodes else hashes[candidate+'-parent']]
        require(details['hashes']==ids and details['nodes_per_move']==nodes)
        require(details['offset']==offset and details['opening_pairs']==pairs)
        require(details['requested_ms']==(None if nodes else 150))
        require(not any(details['missing_nodes'] + details['missing_depth']))
        pgn=path.with_suffix('.pgn')
        record(pgn,archive(path,book))
        rows=list(map(json.loads,path.read_text().splitlines()))[1:-1]
        counts=[[],[]]
        for row in rows:
            for game in row['games']:
                for i,move in enumerate(game['search']):
                    counts[game['white']^(i%2)].append(move)
        details.update(log_sha256=digest(path),pgn_sha256=digest(pgn),
                       turns=list(map(len,counts)),zero_nodes=[sum(n==0 for n,_ in a) for a in counts])
        matches[name]=details
        print(name,details['wins'],details['draws'],details['losses'],details['zero_nodes'],details['zero_depth'],flush=True)
    manifest=here/'matches.json'
    record(manifest,matches)
    proof=verify(reference,[manifest],[book])
    require(proof['games']==24 and proof['reference']==previous['reference'])
    record(here/'verified.json',proof)
    counts={k:v+proof[k] for k,v in previous['archive'].items()}
    record(here/'series.json',dict(previous=digest(prior/'series.json'),increment=digest(here/'verified.json'),
                                   archive=counts,next_offset=112))
    print(counts)

if __name__=='__main__':
    main(Path(sys.argv[1]))
