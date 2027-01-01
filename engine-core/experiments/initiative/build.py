"""Add quiet threat ordering to the firstpass research crate in a fresh directory."""
from pathlib import Path
from hashlib import sha256
from shutil import copytree, copyfile, ignore_patterns
import sys

here = Path(__file__).resolve().parent
src, dst = map(Path, sys.argv[1:])
if sha256((src/'src/search.rs').read_bytes()).hexdigest() != '1cecd66e13a0c5452493dc337d2201a7f742d4bcf1ccff37e981488b00801aaa':
    raise ValueError('expected firstpass')
copytree(src, dst, ignore=ignore_patterns('target','wasmcheck','parity.txt'))
copyfile(here/'initiative.rs',dst/'src/search/initiative.rs')
f=dst/'src/search.rs'
s=f.read_text()
for old,new in [
    ('mod lifts;', 'mod lifts;\nmod initiative;'),
    ('} else if frame.killers[0] == code {','''} else if initiative::forcing(b, mv) {
                initiative::PRIORITY
            } else if frame.killers[0] == code {'''),
    ('310_000 | 320_000)', '310_000 | 320_000 | initiative::PRIORITY)'),
]:
    if s.count(old)!=1:
        raise ValueError(old)
    s=s.replace(old,new)
f.write_text(s)
