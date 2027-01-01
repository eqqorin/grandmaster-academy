"""Verify an isolated sliding attack routine against the original and a slow walk."""
from pathlib import Path
import hashlib
import json
import subprocess
import sys

HERE = Path(__file__).resolve().parent


def check(parent, dest):
    source = (parent / 'src/movegen.rs').read_bytes()
    sha = hashlib.sha256(source).hexdigest()
    if sha != 'f52f7beee32765cee80e5b9908904fced8dd12a8c39c4fd785e6d979422f6382':
        raise ValueError("Different move generator")
    code = source.decode()
    # Keep exactly the directions, step, rays and original slides.
    original = code[code.index('const DIR:'):code.index('const KNIGHT:')] + \
               code[code.index('const fn step('):code.index('const fn jumps(')] + \
               code[code.index('static RAYS:'):code.index('/// Non-pawn attack mask')]
    test = original + (HERE/'lanes.rs').read_text() + (HERE/'blockers.rs').read_text()
    dest.mkdir()
    src = dest / 'probe.rs'
    src.write_text(test)
    output = dest / 'probe'
    subprocess.run(['rustc', '--edition=2021', '-Dwarnings', '-O', '--test', src, '-o', output], check=True)
    lines = subprocess.check_output([output, '--nocapture'], text=True).splitlines()
    kind, rooks, diagonal, bishops = next(s for s in lines if s.startswith('rook ')).split()
    if (kind, diagonal) != ('rook', 'bishop'):
        raise ValueError("Unexpected output")
    return dict(parent=sha, tested=hashlib.sha256(src.read_bytes()).hexdigest(),
                rook=int(rooks), bishop=int(bishops), other_occupancy_patterns=2)


if __name__ == '__main__':
    print(json.dumps(check(*map(Path, sys.argv[1:])), indent=2))
