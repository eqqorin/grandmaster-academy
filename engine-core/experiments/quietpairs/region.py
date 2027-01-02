"""Prevent extrapolation to pawn endings. No changes to search, tests or fitted weights."""
from pathlib import Path
import sys
from examples import HERE,digest,require
from design import change

GLOBAL='d5a06762b6614168790202778d32ab51018a786fc2bcd843b2f29a7df46566e4'
SEARCH='0e6b78ed772dc090ed88cd05cc7c498a98207f9150c74e560dd912a714115d23'


def apply(work):
    root=work/'trial/src'
    failed=(work/'global.log').read_text()
    require('exact_pawn_scores_are_local_to_the_solved_ending ... FAILED' in failed)
    require('left: 28' in failed and 'right: 15' in failed)
    p=root/'eval.rs'
    require(digest(p)==GLOBAL and digest(root/'search.rs')==SEARCH)
    require(digest(root/'pair_params.rs')==digest(HERE/'weights.rs'))
    code=change(p.read_text(),[
        ('    search: bool,','    tuned: bool,'),
        ('let weights = if SEARCH {','let tuned = SEARCH && pair_region(b);\n        let weights = if tuned {'),
        ('entry.search != SEARCH','entry.tuned != tuned'),
        ('                search: SEARCH,','                tuned,'),
    ])
    p.write_text(code+'\n'+(HERE/'region.rs').read_text())


if __name__=='__main__':
    apply(Path(sys.argv[1]))
