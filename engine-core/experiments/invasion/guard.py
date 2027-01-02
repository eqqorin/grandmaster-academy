"""Change only the first-reply reverse-futility test, after horizon.py."""
from pathlib import Path
import sys

p=Path(sys.argv[1]).resolve()
assert p.is_relative_to(Path('engine-core/data').resolve())
source=p/'src/search.rs'
s=source.read_text()
old='''        if depth <= frontier
            && estimate.is_some_and'''
assert 'fn quiet_mate_at_frontier_obeys_limits' in s and s.count(old)==1
new='''        let vulnerable = ply == 1
            && depth == 1
            && (b.occ[0] | b.occ[1]).count_ones() <= 12
            && (b.pieces[1 - b.side][Q] | b.pieces[1 - b.side][R]) != 0
            && b.pieces[b.side][K] & 0xff81_8181_8181_81ff != 0;
        if depth <= frontier
            && !vulnerable
            && estimate.is_some_and'''
source.write_text(s.replace(old,new))
