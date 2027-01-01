"""Check identities and offsets, regenerate PGNs and independently check the reference."""
from pathlib import Path
import json
from math import comb
import sys
from statistics import median

here = Path(__file__).resolve().parent
book = here.parent / 'rookrace/development.pgn'
sys.path.insert(0, str(here.parents[1] / 'scripts'))
sys.path.insert(0, str(here.parent/'initiative'))
from archive_match import archive
from gauntlet import digest
from match_report import report
from verify_reference import verify
from audit import require, record

hashes = json.loads((here/'builds.json').read_text())
previous = json.loads((here.parent/'evasions/builds.json').read_text())
schedule = [('castle-parent',213,12,12000), ('castle-external',225,4,None),
            ('pawns-parent',229,16,12000), ('pawns-external',245,8,None)]
validation = here / 'validation.pgn'


def check(name,offset,pairs,nodes,book=book,ms=150):
    path=here/(name+'.jsonl')
    details=report(path,book)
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
    return details


def main(reference):
    require(hashes['reference']==previous['reference']==digest(reference))
    require(hashes['previous']==previous['evasions'])
    if '--longer' in sys.argv:
        d=check('castle-longer',253,3,None,ms=300)
        manifest=here/'longer.json'
        record(manifest,{'castle-longer':d})
        proof=verify(reference,[manifest],[book])
        require(proof['games']==6)
        record(here/'longer-proof.json',proof)
        print(proof)
        return
    if '--validation' in sys.argv:
        from research_openings import exclude, BOOK
        prior=exclude([BOOK,*here.parent.glob('*/development.pgn')])
        added=exclude([validation])
        require(len(added)==192 and not (prior & added))
        d=check('castle-validation',0,96,12000,validation)
        w,l=d['pairs_ahead'],d['pairs_behind']
        p=min(1,2*sum(comb(w+l,n) for n in range(min(w,l)+1))/2**(w+l))
        d.update(sign_test=round(p,7),disjoint_plies=[8,16])
        record(here/'validation.json',{'castle-validation':d})
        print(w,l,p)
        return
    require(digest(book)==json.loads((here.parent/'initiative/matches.json').read_text())['release-external']['book'])
    matches={e[0]:check(*e) for e in schedule}
    manifest=here/'matches.json'
    record(manifest,matches)
    proof=verify(reference,[manifest],[book])
    require(proof['games']==24 and proof['reference']==json.loads((here.parent/'initiative/verified.json').read_text())['reference'])
    record(here/'verified.json',proof)
    for k,v in matches.items():
        print(k,*(v[f] for f in ('wins','draws','losses','zero_depth','median_elapsed_ms','median_depth','median_nodes')))


if __name__=='__main__':
    main(Path(sys.argv[1]))
