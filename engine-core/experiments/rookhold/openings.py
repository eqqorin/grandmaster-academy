"""Exclude historical books, including parallel studies and reflected boards."""
from pathlib import Path
import json
import subprocess as sp
import sys

import chess

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent/'rookrace'))
import openings
from openings import future
import research_openings

OTHER = '6d6f4cad6ac0856b12c06931c1078da8a339661f'
MORE = ('diagnosis/development', 'exchanges/development', 'exchanges/deeper',
        'twopawns/validation', 'conversion/development', 'conversion/deeper', 'conversion/retest')


def canonical(b):
    flipped = b.mirror()
    return min(position.board_fen() for position in
               (b, b.transform(chess.flip_horizontal), flipped, flipped.transform(chess.flip_horizontal)))


def configure(cache):
    openings.configure()
    future.SEED = 7440281
    future.COUNT = 64
    future.WIDTH = 2
    research_openings.fingerprint = future.fingerprint = canonical
    future.PRIOR.append(HERE.parent/'rookrace/development.pgn')
    for path in MORE:
        name = path + '.pgn'
        data = sp.check_output(['git','show',OTHER+':engine-core/experiments/'+name])
        p = cache/name
        p.parent.mkdir(parents=True, exist_ok=True)
        if not p.exists():
            with p.open('xb') as file:
                file.write(data)
        future.require(data == p.read_bytes())
        future.PRIOR.append(p)


if __name__=='__main__':
    configure(Path(sys.argv[1]))
    dest = Path(sys.argv[2])
    if len(sys.argv)==4:
        future.make(dest, Path(sys.argv[3]))
    print(json.dumps(future.audit(dest),indent=2))
