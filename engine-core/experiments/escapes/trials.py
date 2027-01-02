"""Fixed-node trials. No oracle is passed to a playing engine."""
from hashlib import sha256
import json
from pathlib import Path
import sys

import chess.engine
from keys import diagram, load, digest, HERE, require
from decisions import LIFTS, configure, probe
from screen import screen

LABELS=('default','combined','order','value','both')


def play(path):
    source=load(HERE/'keys.json')
    records=[bytes.fromhex(s) for s in source['keys']]
    require(sha256(b''.join(records)).hexdigest()==source['sample_sha256'])
    answers={}
    with chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120) as e:
        configure(e)
        for n in (4000,20000):
            moves=[]
            used=0
            for row in records:
                b,_,_=diagram(row)
                result=e.analyse(b,chess.engine.Limit(nodes=n),game=object())
                require(0 < result['nodes'] <= n)
                b.variation_san(result['pv'])
                m=result['pv'][0]
                require(b.is_legal(m))
                moves.append(m.uci())
                used+=result['nodes']
            answers[n]=dict(nodes=used,moves=' '.join(moves))
    return dict(engine=digest(path),sample=source['sample_sha256'],answers=answers)


def write(dest, value):
    with dest.open('x') as f:
        print(json.dumps(value,indent=2),file=f)


def run(work,name,exe):
    require(name in LABELS)
    if name in LABELS[:2]:
        require(digest(exe)==load(LIFTS/f'bench-{name}.json')['engine'])
    else:
        write(work/f'bench-{name}.json',screen(exe))
        print(name,'benchmark complete',flush=True)
    write(work/f'early-{name}.json',probe(exe))
    print(name,'early complete',flush=True)
    write(work/f'exact-{name}.json',play(exe))
    print(name,'exact complete',flush=True)


if __name__=='__main__':
    run(Path(sys.argv[1]),sys.argv[2],Path(sys.argv[3]))
