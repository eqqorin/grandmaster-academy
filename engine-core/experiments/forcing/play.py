"""Compare the new search against both earlier builds using equal budgets."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import sys

from positions import HERE, previous, history
from games import STOCKFISH, digest, normal, run


def play(group, paths):
    report = json.loads((HERE / 'checks.json').read_text())
    hashes = list(map(digest, paths))
    timed = group == "normal"
    if hashes[-1] != STOCKFISH or (not timed and hashes != report["sha256"]):
        raise ValueError('Unexpected engines')
    rows = previous() + json.loads((HERE / 'positions.json').read_text())
    if timed:
        if len(paths) != 3:
            raise ValueError('Expected the final default, guarded and Stockfish builds')
        pgn, results = [], []
        for name, engine in zip(('default','guarded'), paths[:2]):
            scores, games, settings = normal(engine, paths[-1])
            pgn.extend(g.replace('Crownforge trial','Crownforge '+name) for g in scores)
            results.extend(dict(version=name, **game) for game in games)
    else:
        jobs = []
        for check in report['rows']:
            i = check['index']
            if group == 'repeat':
                if not 64 <= i < 128 or check['default']['move'] == check['before']['move']:
                    continue
                versions = [0,1,2]
            elif group == 'fresh':
                if i < report['archived'] or not check['reference']:
                    continue
                versions = [1,2]
            else:
                raise ValueError('Expected repeat, fresh, or normal')
            b = history(rows[i], 'moves')
            for j in versions:
                name = ('default','before','guarded')[j]
                jobs.append((len(jobs)+1, [i,b.ply()], b.copy(), report['nodes'], name,
                             paths[j], paths[3], check[name]['san']))
        with ThreadPoolExecutor(3) as pool:
            data = list(pool.map(run, jobs))
        results = [r for r, _, _ in data]
        pgn = [g for _, g, _ in data]
        settings = data[0][2]
    if settings != report['settings']:
        raise ValueError('Reference configuration changed')
    out = dict(sha256=hashes, settings=settings, games=results)
    (HERE / (group+'.json')).write_text(json.dumps(out, separators=(',',':'))+'\n')
    (HERE / (group+'.pgn')).write_text('\n\n'.join(pgn)+'\n')


if __name__ == '__main__':
    play(sys.argv[1], list(map(Path,sys.argv[2:])))
