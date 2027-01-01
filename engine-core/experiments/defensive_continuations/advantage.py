"""Test conversion from the new position before 28.c4 with both colors' earlier moves fixed."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import sys
from conversion import drawn
from probe import HERE, STOCKFISH, digest, start
from replay import run


def position():
    game = drawn()
    b = game.board()
    for mv in list(game.mainline_moves())[:54]:
        b.push(mv)
    if b.fen() != json.loads((HERE / 'repeat.json').read_text())['divergence']['fen']:
        raise ValueError('Unexpected position')
    return b


if __name__ == '__main__':
    parent, trial, ref = map(Path, sys.argv[1:4])
    hashes = list(map(digest, (parent, trial, ref)))
    if hashes != json.loads((HERE / 'line.json').read_text())['sha256'] or hashes[-1] != STOCKFISH:
        raise ValueError('Wrong engines')
    dataset = sys.argv[4]
    if dataset == 'advantage':
        positions = [(54, position(), n) for n in [20000, 10000, 50000, 100000]]
    elif dataset == 'earlier':
        positions = [(ply, start(ply), 100000) for ply in (48, 38)]
    else:
        raise ValueError('Expected advantage or earlier')
    jobs = []
    for ply, b, n in positions:
        for label, path in [('prior', parent), ('trial', trial)]:
            jobs.append((len(jobs)+1, ply, b.copy(), n, label, path, ref, None))
    with ThreadPoolExecutor(3) as pool:
        data = list(pool.map(run, jobs))
    report = dict(sha256=hashes, games=[g for g, _, _ in data], settings=data[0][2])
    (HERE / (dataset + '.pgn')).write_text('\n\n'.join(p for _, p, _ in data)+'\n')
    (HERE / (dataset + '.json')).write_text(json.dumps(report, separators=(',', ':'))+'\n')
