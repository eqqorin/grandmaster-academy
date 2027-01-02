"""Collect the native timing string without changing the gauntlet's clocks or results."""
from pathlib import Path
import sys
from prepare import change, require, digest, HERE

source=HERE.parents[1]/'scripts/gauntlet.py'
require(digest(source)=='98e1977feab82bbc4b293dd0af1a3f8e39b4fb654f2f6b33014c97a897683d2c')
script=change(source.read_text(),[
    ('    search = []','    search = []\n    stages = []'),
    ('        if reply.move not in board.legal_moves:', '''        if side == 0:
            fields = reply.info.get('string', '').split()
            stages.append(list(map(int, fields[1:])) if fields[:1] == ['stages'] else None)
        if reply.move not in board.legal_moves:'''),
    ('elapsed_ms=times, search=search,','elapsed_ms=times, search=search, stages=stages,'),
    ('str(binary), timeout=60)) for binary in config.binaries]',
     "[str(binary), '--stages'] if i == 0 else str(binary), timeout=60))\n            for i, binary in enumerate(config.binaries)]")
])
with (Path(sys.argv[1])/'instrumented.py').open('x') as f:
    f.write(script)
