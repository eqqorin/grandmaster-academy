"""Restart both versions with the actual move history and fresh engines."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import sys

import chess
import chess.pgn

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'minor_endings'))
from matches import STOCKFISH, digest, normal, run


def position(index, plies):
    with (HERE.parent / 'minor_endings/line.pgn').open() as stream:
        for _ in range(index):
            game = chess.pgn.read_game(stream)
    if not game or game.errors or game.headers['White'] != 'Crownforge trial':
        raise ValueError('Invalid source')
    b = game.board()
    for mv in list(game.mainline_moves())[:plies]:
        b.push(mv)
    if b.ply() != plies:
        raise ValueError('Short game')
    return b


def positions(group, hashes):
    if group in ('line', 'repeat'):
        cases = [(6, 90, 20000), (6, 48, 20000)]
        if group == 'line':
            cases.extend([(6, 90, 10000), (6, 90, 50000), (2, 94, 20000)])
        for index, ply, nodes in cases:
            yield [index, ply], position(index, ply), nodes, {}
    elif group == 'changes':
        archive = json.loads((HERE / 'archive.json').read_text())
        if archive['sha256'] != hashes or archive['nodes'] != 20000:
            raise ValueError('Mismatched archive')
        for key, rows in archive['groups'].items():
            for i, row in enumerate(rows):
                # Replay the failed development case even if the final builds agree.
                guard = row['fen'] == '8/7p/8/2BK4/8/1k5P/3R1PP1/q7 w - - 0 47'
                if not guard and row['prior']['move'] == row['trial']['move']:
                    continue
                b = chess.Board()
                for token in row['moves'].split():
                    b.push_uci(token)
                if b.fen() != row['fen'] or b.is_game_over() or b.is_repetition(3):
                    raise ValueError('Wrong history')
                yield [key, i], b, 20000, {name: row[name]['san'] for name in ('prior', 'trial')}
    else:
        raise ValueError('Expected line, repeat, changes or normal')


if __name__ == '__main__':
    parent, candidate, ref = map(Path, sys.argv[1:4])
    group = sys.argv[4]
    hashes = list(map(digest, (parent, candidate, ref)))
    if hashes[-1] != STOCKFISH or len(set(hashes)) != 3:
        raise ValueError('Unexpected reference or identical binaries')
    if group == 'normal':
        records, games, settings = normal(candidate, ref)
        hashes = hashes[1:]
    else:
        jobs = []
        for source, b, budget, expected in positions(group, hashes):
            for label, exe in [('prior', parent), ('trial', candidate)]:
                jobs.append((len(jobs)+1, source, b.copy(), budget, label, exe, ref, expected.get(label)))
        with ThreadPoolExecutor(2) as pool:
            data = list(pool.map(run, jobs))
        games = [g for g, _, _ in data]
        records = [pgn for _, pgn, _ in data]
        settings = data[0][2] if data else None
    (HERE / (group + '.pgn')).write_text('\n\n'.join(records) + '\n')
    report = dict(sha256=hashes, games=games, settings=settings)
    (HERE / (group + '.json')).write_text(json.dumps(report, separators=(',', ':')) + '\n')
