"""Measure the combined patch on two previously checked sets of five-piece exercises."""
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import sys

import chess.engine
import chess.syzygy

from outcomes import HERE, ROOT, compare, configure, digest, diagram, proof, remaining


def analyze(source, candidate):
    previous = json.loads((HERE/'outcomes.json').read_text())
    if digest(candidate) in previous['engines']:
        raise ValueError('Expected the combined build')
    for line in (ROOT/'syzygy.sha256').read_text().splitlines():
        expected, file = line.split()
        if digest(source/'syzygy'/file) != expected:
            raise ValueError(file)
    traps = list(remaining(source))
    if sha256(b''.join(row for row,_ in traps)).hexdigest() != previous['sample']:
        raise ValueError('Different promotion traps')
    only = source/'only.bin'
    if digest(only) != json.loads((ROOT/'tablecheck.json').read_text())['additional_sample']:
        raise ValueError('Different sole winning moves')
    data = only.read_bytes()
    single = [(data[i:i+8],None) for i in range(0,len(data),8)]
    if len(single)!=1024 or len(traps)!=4867:
        raise ValueError('Wrong number of positions')
    checks = {}
    unique = set()
    with (chess.syzygy.open_tablebase(str(source/'syzygy')) as tb,
          chess.engine.SimpleEngine.popen_uci(str(candidate.resolve()), timeout=90) as player):
        configure(player)
        for name, rows in [('traps',traps),('only',single)]:
            totals = Counter()
            errors = []
            records = sha256()
            for i,(row,label) in enumerate(rows):
                b,key = diagram(row)
                if row in unique:
                    raise ValueError('Repeated position')
                unique.add(row)
                if label is None:
                    label = bytes((b.legal_moves.count(),4,4,1,0))
                _,outcomes = compare(tb,row,label)
                answer = proof(player,b,4000)
                result = {0:'loss',2:'draw',4:'win'}[outcomes[answer['move']]]
                totals[result] += 1
                if result!='win':
                    errors.append([i,answer['move'],result])
                records.update(json.dumps([b.fen(),answer,result],sort_keys=True).encode())
            print(name, totals,file=sys.stderr,flush=True)
            checks[name] = dict(sample=sha256(b''.join(row for row,_ in rows)).hexdigest(),totals=totals,
                                signature=records.hexdigest(),misses=errors)
    return dict(engine=digest(candidate),nodes=4000,checks=checks)


if __name__ == '__main__':
    print(json.dumps(analyze(*map(Path,sys.argv[1:])),indent=2))
