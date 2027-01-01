"""Verify the fresh deeper matches independently of both 12k screens."""
from verify import here, hashes, check, require, record, digest, verify
from research_openings import exclude, BOOK
from pathlib import Path
import json, sys

if __name__=='__main__':
    ref=Path(sys.argv[1])
    ids=json.loads((here/'deeper-builds.json').read_text())
    book=here/'deeper.pgn'
    require(ids['book']==digest(book) and ids['reference']==hashes['reference']==digest(ref))
    require(ids['history']==hashes['history'])
    if len(sys.argv)==2:
        prior=exclude([BOOK,here.parent/'twopawns/validation.pgn',*here.parent.glob('*/development.pgn')])
        new=exclude([book])
        require(len(new)==112 and not new.intersection(prior))
    files=[]
    for tag in sys.argv[2:] or ['parent','external']:
        name='combined-'+tag
        internal=tag=='parent'
        d=check(name,0 if internal else 48,48 if internal else 8,24000 if internal else None,
                book,200,[ids['combined'],ids['history' if internal else 'reference']])
        path=here/(name+'.json')
        record(path,{name:d})
        files.append(path)
        print(name,*(d[k] for k in ('wins','draws','losses','zero_depth','median_elapsed_ms','median_depth')))
    if len(sys.argv)==2:
        proof=verify(ref,files,[book])
        require(proof['games']==16)
        record(here/'deeper-verified.json',proof)
