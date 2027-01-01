"""Check identities and offsets, regenerate PGNs and independently check the reference."""
from pathlib import Path
import json
from math import comb
import sys
from statistics import median

here = Path(__file__).resolve().parent
book = here / 'development.pgn'
sys.path.insert(0, str(here.parents[1] / 'scripts'))
sys.path.insert(0, str(here.parent/'initiative'))
from archive_match import archive
from gauntlet import digest
from match_report import report
from verify_reference import verify
from audit import require, record

hashes = json.loads((here/'builds.json').read_text())
previous = json.loads((here.parent/'conversion/builds.json').read_text())
schedule = {
    'trade-parent': (0,32,12000,0),
    'trade-external': (32,8,None,150),
    'trade-longer': (40,4,None,300),
    'guard-parent': (44,64,12000,0),
    'guard-external': (108,8,None,150),
    'guard-longer': (116,4,None,300),
    'direct-parent': (120,16,12000,0),
    'direct-external': (136,8,None,150)
}


def check(name,offset,pairs,nodes,book=book,ms=150,ids=None):
    path=here/(name+'.jsonl')
    details=report(path,book)
    if ids is None:
        ids=[hashes[name.split('-')[0]],hashes['previous' if nodes else 'reference']]
    require(details['hashes']==ids and details['nodes_per_move']==nodes)
    require(details['offset']==offset and details['opening_pairs']==pairs)
    require(details['requested_ms']==(None if nodes else ms))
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
                   turns=list(map(len,counts)),zero_nodes=[sum(n==0 for n,_ in a) for a in counts],
                   median_nodes=[median(n for n,_ in a) for a in counts],
                   median_depth=[median(d for _,d in a) for a in counts])
    if nodes:
        w,l=details['pairs_ahead'],details['pairs_behind']
        p=min(1,2*sum(comb(w+l,n) for n in range(min(w,l)+1))/2**(w+l))
        details['two_sided_sign_test']=round(p,7)
    return details


def main(reference,tags):
    from research_openings import exclude, BOOK
    require(digest(reference)==previous['reference']==hashes['reference'])
    require(hashes['previous']==previous['history'] and digest(book)==hashes['book'])
    if not tags:
        prior=exclude([BOOK,here.parent/'twopawns/validation.pgn',
                       here.parent/'conversion/deeper.pgn',here.parent/'conversion/retest.pgn',
                       *[p for p in here.parent.glob('*/development.pgn') if p!=book]])
        added=exclude([book])
        require(len(added)==288 and not (prior & added))
    files=[]
    for name in tags or schedule:
        offset,pairs,nodes,ms=schedule[name]
        d=check(name,offset,pairs,nodes,ms=ms)
        f=here/(name+'.json')
        record(f,{name:d})
        files.append(f)
        print(name,*(d[k] for k in ('wins','draws','losses','zero_depth','median_elapsed_ms','median_depth')))
    if not tags:
        proof=verify(reference,files,[book])
        require(proof['games']==64)
        record(here/'verified.json',proof)
        print(proof['wins'],proof['draws'],proof['losses'])


if __name__=='__main__':
    main(Path(sys.argv[1]),sys.argv[2:])
