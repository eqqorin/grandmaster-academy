"""Play every changed choice against the same external opponent and budget."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import sys

from roots import HERE, board
sys.path.insert(0, str(HERE.parent / 'defensive_continuations'))
from replay import run, STOCKFISH, digest


def play(paths):
    report = json.loads((HERE / 'independent.json').read_text())
    roots = json.loads((HERE / 'positions.json').read_text())
    hashes = list(map(digest, paths))
    if hashes != report['sha256'] or hashes[-1] != STOCKFISH:
        raise ValueError('Unexpected engines')
    jobs = []
    for r in report['records']:
        if r['default']['move'] == r['trial']['move']:
            continue
        i = r['index']
        for label, binary in zip(('default', 'trial'), paths[:2], strict=True):
            jobs.append((len(jobs)+1, i, board(roots[i]), report['nodes'], label,
                         binary, paths[2], r[label]['san']))
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(run, jobs))
    if any(settings != report['settings'] for _, _, settings in results):
        raise ValueError('Unexpected settings')
    data = dict(sha256=hashes, settings=report['settings'], nodes=report['nodes'],
                games=[g for g, _, _ in results])
    (HERE/'continuations.pgn').write_text('\n\n'.join(t for _, t, _ in results) + '\n')
    (HERE/'continuations.json').write_text(json.dumps(data, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    play([Path(p).resolve() for p in sys.argv[1:]])
