"""Remove clock variance by replaying both builds with equal node requests on the 20 diagrams."""
from argparse import ArgumentParser, Namespace
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path

import chess
import chess.engine

from decisions import STOCKFISH, digest, record, NODES
from archive import positions
from gauntlet import paired, summarize
from match_report import validate_search


def trial(args):
    version, index, start, binary, reference = args
    config = Namespace(binaries=(binary, reference), full_reference=True,
                       limit=chess.engine.Limit(nodes=NODES))
    row = paired(config, (index, chess.Board(start['fen'])))
    row.update(start=start, version=version)
    return row


def run(names, paths, starts, jobs, log):
    if len(set(map(digest, paths))) != 3 or digest(paths[-1]) != STOCKFISH:
        raise ValueError('Expected distinct builds and Stockfish 19')
    work = [(name, i, start, exe, paths[-1]) for i, start in enumerate(starts)
            for name, exe in zip(names, paths[:2], strict=True)]
    with log.open('x') as stream, ThreadPoolExecutor(max_workers=jobs) as pool:
        def emit(row):
            print(json.dumps(row, separators=(',', ':')), file=stream, flush=True)
        emit(dict(sha256=list(map(digest, paths)), nodes=NODES, jobs=jobs))
        for row in pool.map(trial, work):
            emit(row)
            print(row['index'] + 1, row['version'], [g['score'] for g in row['games']], flush=True)
        emit(dict(complete=True))


def audit(names, starts, log):
    header, *rows, end = map(json.loads, log.read_text().splitlines())
    if (end != dict(complete=True) or header['nodes'] != NODES or header['sha256'][2] != STOCKFISH
            or len(set(header['sha256'])) != 3 or len(rows) != 2 * len(starts)):
        raise ValueError('Invalid fixed-node comparison')
    games, different, changed = [], [], []
    for i, start in enumerate(starts):
        pair = rows[2 * i:2 * i + 2]
        for name, row in zip(names, pair, strict=True):
            ref = row['reference']
            if (row['index'] != i or row['start'] != start or row['version'] != name
                    or ref['settings'] != {'Threads': 1, 'Skill Level': 20, 'UCI_LimitStrength': False}
                    or ref['name'] != 'Stockfish 19' or ref['ponder'] or not ref['network']
                    or [g['white'] for g in row['games']] != [i % 2, 1 - i % 2]):
                raise ValueError('Unexpected settings or colors')
            for game in row['games']:
                board = chess.Board(start['fen'])
                first = game['white'] ^ int(board.turn == chess.BLACK)
                validate_search(dict(game, white=first), len(game['moves'].split()))
                if any(n is not None and n > NODES for n, _ in game['search'][first::2]):
                    raise ValueError('Crownforge exceeded its node limit')
                games.append(record(board, i + 1, name, game))
        for a, b in zip(pair[0]['games'], pair[1]['games'], strict=True):
            case = dict(diagram=i + 1, color='black' if a['white'] else 'white',
                        prior=a['score'], candidate=b['score'])
            if a['moves'] != b['moves']:
                different.append(case)
            if a['score'] != b['score']:
                changed.append(case)
    pgn = log.with_suffix('.pgn')
    content = '\n\n'.join(games) + '\n'
    if pgn.exists() and pgn.read_text() != content:
        raise ValueError('PGN differs from legal replay')
    if not pgn.exists():
        pgn.write_text(content)
    return dict(results={name: summarize(rows[j::2]) for j, name in enumerate(names)},
                different_moves=different, different_results=changed)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('log', type=Path)
    parser.add_argument('--play', nargs=3, type=Path, metavar=('PRIOR', 'CANDIDATE', 'SF'))
    parser.add_argument('--jobs', type=int, default=1, choices=range(1, 9))
    args = parser.parse_args()
    names = ('prior', 'candidate')
    diagrams = list(positions())
    if len(diagrams) != 20:
        raise ValueError('Unexpected diagram count')
    if args.play:
        run(names, [p.resolve() for p in args.play], diagrams, args.jobs, args.log)
    print(json.dumps(audit(names, diagrams, args.log), indent=2))
