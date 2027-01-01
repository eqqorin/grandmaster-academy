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


# Repeat every changed decision from the broad comparison, even if the
# narrower extension now picks the same move as the previous engine.
BROAD_CHANGES = (0, 2, 3, 14, 15, 18, 28, 33, 43, 48, 52, 63)


def samples(hashes):
    rows = []
    for name in ('archive', 'fresh'):
        report = json.loads((HERE / (name + '.json')).read_text())
        block = report['groups']['discoveries']
        if report['sha256'] != hashes or report['nodes'] != 20_000 or len(block) != 64:
            raise ValueError('Archive size, budget or engine mismatch')
        rows.extend(block)
    return rows


def starts(group, hashes):
    if group == 'training':
        report = json.loads((HERE.parent / 'development/original.json').read_text())
        row = next(r for r in report['records'] if r['index'] == 1 and r['plies'] == 22)
        yield [1, 22], history(row, 'history'), row['budget'], {}
    elif group == 'confirmation':
        rows = samples(hashes)
        for index in (101, 103):
            row = rows[index]
            yield [index, row['ply']], history(row, 'moves'), 20_000, row
    elif group == 'archive':
        for index, row in enumerate(samples(hashes)):
            if index in BROAD_CHANGES or row['prior']['move'] != row['trial']['move']:
                yield [index, row['ply']], history(row, 'moves'), 20_000, row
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
