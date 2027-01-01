"""Play the declared continuations with the full game history. Record every result."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import sys

import chess

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'queen_forks'))
from replays import STOCKFISH, digest, normal, position, run


def history(row, field):
    b = chess.Board()
    for token in row[field].split():
        b.push_uci(token)
    if b.fen() != row['fen']:
        raise ValueError('Position disagrees with played history')
    return b


def starts(group, hashes):
    if group == 'training':
        report = json.loads((HERE.parent / 'development/original.json').read_text())
        row = next(r for r in report['records'] if r['index'] == 1 and r['plies'] == 22)
        yield [1, 22], history(row, 'history'), row['budget'], {}
    elif group == 'archive':
        report = json.loads((HERE / 'archive.json').read_text())
        if report['sha256'] != hashes:
            raise ValueError('Engine mismatch')
        for index, row in enumerate(report['groups']['discoveries']):
            if row['prior']['move'] != row['trial']['move']:
                yield [index, row['ply']], history(row, 'moves'), report['nodes'], row
    elif group == 'endings':
        for index, ply in ((6, 90), (2, 94)):
            yield [index, ply], position(index, ply), 20_000, {}
    else:
        raise ValueError('Unknown group')


def play_group(group):
    jobs = []
    for source, b, budget, row in starts(group, hashes):
        for name, exe in zip(('prior', 'trial'), (prior, trial)):
            expected = row[name]['san'] if row else None
            jobs.append((len(jobs)+1, source, b.copy(), budget, name, exe, sf, expected))
    with ThreadPoolExecutor(3) as pool:
        results = list(pool.map(run, jobs))
    if not results:
        return [], [], None
    return [g for _, g, _ in results], [r for r, _, _ in results], results[0][2]


if __name__ == '__main__':
    prior, trial, sf = map(Path, sys.argv[1:4])
    group = sys.argv[4]
    hashes = list(map(digest, (prior, trial, sf)))
    if hashes[2] != STOCKFISH or hashes[0] == hashes[1]:
        raise ValueError('Unexpected binaries')
    if group == 'normal':
        pgn, games, settings = normal(trial, sf)
        hashes = hashes[1:]
    else:
        pgn, games, settings = play_group(group)
    report = dict(sha256=hashes, games=games, settings=settings)
    output = 'continuations' if group == 'archive' else group
    (HERE / (output+'.json')).write_text(json.dumps(report, separators=(',', ':'))+'\n')
    if pgn:
        (HERE / (output+'.pgn')).write_text('\n\n'.join(pgn)+'\n')
