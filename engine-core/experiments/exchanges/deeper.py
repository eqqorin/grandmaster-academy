"""Separate verification of the second book and its two time controls."""
from verify import here, hashes, check, require, record, digest, verify, book
from research_openings import exclude, BOOK
from pathlib import Path
import json,sys
if __name__=='__main__':
    ref=Path(sys.argv[1])
    refbook=here/'deeper.pgn'
    require(digest(ref)==hashes['reference'])
    require(digest(refbook)==hashes['deeper'])
    prior=exclude([BOOK,here.parent/'twopawns/validation.pgn',here.parent/'conversion/deeper.pgn',
                   here.parent/'conversion/retest.pgn',*here.parent.glob('*/development.pgn')])
    added=exclude([refbook])
    require(len(added)==136 and not (prior & added))
    for tag in sys.argv[2:] or ['guard-deeper','direct-longer']:
        require(tag in ['direct-longer','guard-deeper'])
        if tag=='guard-deeper':
            d=check(tag,0,64,24000,refbook,ids=[hashes['guard'],hashes['previous']])
        else:
            d=check(tag,64,4,None,refbook,350,[hashes['direct'],hashes['reference']])
        record(here/(tag+'.json'),{tag:d})
        print(tag,*(d[k] for k in ('wins','draws','losses','zero_depth','median_elapsed_ms','median_depth')))
        if tag=='direct-longer':
            proof=verify(ref,[here/(tag+'.json')],[refbook])
            require(proof['games']==8)
            record(here/'deeper-verified.json',proof)
