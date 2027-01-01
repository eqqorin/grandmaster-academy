"""UCI puzzles, no tablebase access during search. Keys checked only after each run."""
from collections import defaultdict
from hashlib import sha256
from math import comb
from pathlib import Path
import json
import sys
import chess.engine

from wide import HERE, diagram, digest, load, require
from keys import group
sys.path.insert(0, str(HERE.parent / 'pawnnet'))
import spaced
from decisions import configure

PREVIOUS = HERE.parent / 'pawnnet'
BUDGETS = (4000, 20000, 120000)


def positions(source):
    path = HERE if source == 'wide' else PREVIOUS
    data = load(path / 'keys.json')
    rows = [bytes.fromhex(x) for x in data['keys']]
    require(len(rows) == len(set(rows)) == data['sample'])
    require(sha256(b''.join(rows)).hexdigest() == data['sample_sha256'])
    for i, row in enumerate(rows):
        if source == 'old' and row[0] != 3:
            continue
        board, move, _ = (diagram if source == 'wide' else spaced.diagram)(row)
        for n in (BUDGETS if row[0] == 3 else [20000]):
            yield (i, group(row), n, board, move)


def run(source, exe):
    require(source in ('old', 'wide'))
    attempts = []
    with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()), timeout=120) as cf:
        configure(cf)
        for i, _, n, b, _ in positions(source):
            info = cf.analyse(b, chess.engine.Limit(nodes=n), game=object())
            require(0 < info['nodes'] <= n and info['depth'] > 0)
            check = b.copy()
            for move in info['pv']:
                require(check.is_legal(move))
                check.push(move)
            attempts.append([i, n, info['pv'][0].uci(), info['nodes'], info['depth']])
    path = HERE if source == 'wide' else PREVIOUS
    return dict(engine=digest(exe), keys=digest(path / 'keys.json'), attempts=attempts)


def sign(a, b):
    n = a + b
    return min(1, 2 * sum(comb(n, i) for i in range(min(a, b) + 1)) / 2**n)


def audit(source):
    files = [load(HERE / (source + '-' + name + '.json')) for name in ('parent', 'trial')]
    parent = load(PREVIOUS / 'screen.json')['engines'][3]
    trial = load(HERE / 'checks.json')['files']['target/release/uci']
    require([r['engine'] for r in files] == [parent, trial])
    path = HERE if source == 'wide' else PREVIOUS
    require(all(r['keys'] == digest(path / 'keys.json') for r in files))
    bins = defaultdict(lambda: dict(sample=0, parent=0, trial=0, gains=[], losses=[],
                                   changed=0, nodes=[0, 0]))
    control = 0
    for spec, a, z in zip(positions(source), *(r['attempts'] for r in files), strict=True):
        i, label, n, b, key = spec
        row = bins[f'{label}-{n}']
        row['sample'] += 1
        for j, answer in enumerate((a, z)):
            require(answer[:2] == [i, n] and 0 < answer[3] <= n and answer[4] > 0)
            row['nodes'][j] += answer[3]
            row[('parent', 'trial')[j]] += int(b.parse_uci(answer[2]) == key)
        if label[0] != 'r':
            control += 1
            require(a == z)
        if a[2] != z[2]:
            row['changed'] += 1
            if a[2] == key.uci():
                row['losses'].append(i)
            if z[2] == key.uci():
                row['gains'].append(i)
    for row in bins.values():
        a, b = len(row['gains']), len(row['losses'])
        require(row['trial'] - row['parent'] == a - b)
        row['p_two_sided'] = sign(a, b)
    main = bins['r-4-king-20000']
    require(main['sample'] > 0)
    return dict(primary=main, negative_controls=control, groups=dict(bins))


if __name__ == '__main__':
    name, option = sys.argv[1:]
    if option == '--audit':
        print(json.dumps(audit(name), indent=2))
    else:
        print(json.dumps(run(name, Path(option)), separators=(',', ':')))
