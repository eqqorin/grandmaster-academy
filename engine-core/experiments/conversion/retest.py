"""Compare the revised scoring terms with the shipping build on unused openings."""
from verify import here, hashes, check, require, record, digest
from research_openings import exclude, BOOK

if __name__=='__main__':
    test=here/'retest.pgn'
    prior=exclude([BOOK,here.parent/'twopawns/validation.pgn',here/'deeper.pgn',
                   *here.parent.glob('*/development.pgn')])
    fresh=exclude([test])
    require(len(fresh)==128 and not (prior & fresh))
    name='revised-parent'
    d=check(name,0,64,12000,book=test,ids=[hashes['revised'],hashes['history']])
    require(d['book']==hashes['retest']==digest(test))
    record(here/(name+'.json'),{name:d})
    print(name,*(d[k] for k in ('wins','draws','losses','zero_depth','median_depth',
                               'pairs_ahead','pairs_tied','pairs_behind','two_sided_sign_test')))
