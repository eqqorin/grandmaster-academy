"""Make a disposable copy of the defensive parent for a separate speed check."""
from pathlib import Path
import json
import shutil
import sys
from materialize import BASE, HERE, digest, require


def build(parent, out):
    require(digest(parent / 'src/search.rs') == BASE)
    proof = json.loads((HERE / 'blockers.json').read_text())
    require(digest(parent / 'src/movegen.rs') == proof['parent'])
    out.mkdir()
    for f in ('Cargo.toml', 'Cargo.lock', 'build.rs', 'kpk_gen.rs'):
        shutil.copyfile(parent / f, out / f)
    for d in ('book', 'net', 'src', 'tests', 'weights'):
        shutil.copytree(parent / d, out / d)
    file = out / 'src/movegen.rs'
    old = file.read_text()
    begin = old.index('#[inline]\nfn slides(')
    end = old.index('/// Non-pawn attack mask', begin)
    code = (HERE / 'lanes.rs').read_text().replace('fn fast(', 'fn slides(')
    file.write_text(old[:begin] + code + old[end:])


if __name__ == '__main__':
    build(*map(Path, sys.argv[1:]))
