"""Compare both offline builds on disjoint positions with exactly one winning move."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine
from score import configure, digest, tactics


def run(directory):
    paths = [directory / f'{tag}-uci' for tag in ('clean', 'trial')]
    hashes = [digest(p) for p in paths]
    sample = directory / 'only.bin'
    expected = json.loads((directory / 'tablecheck.json').read_text())['additional_sample']
    if hashes != json.loads((directory / 'promotions.json').read_text())['engines']:
        raise ValueError('Search binaries changed')
    if digest(sample) != expected or sample.stat().st_size != 8192:
        raise ValueError('Sample changed')
    data = sample.read_bytes()
    keys = [data[i:i+8] for i in range(0, len(data), 8)]
    with ExitStack() as stack:
        players = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(
            str(p.resolve()), timeout=90)) for p in paths]
        for p in players:
            configure(p)
        return dict(engines=hashes, sample=expected, trials=[tactics(players, keys, n) for n in (500,4000)])


if __name__ == '__main__':
    print(json.dumps(run(Path(sys.argv[1])), indent=2))
