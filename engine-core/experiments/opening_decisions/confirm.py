"""Post-hoc check of the changed result, including original game history."""
from argparse import ArgumentParser
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
import io
import json
from pathlib import Path

import chess
import chess.engine
import chess.pgn

from diagnose import CORE, HERE, STOCKFISH, configure, digest
from outcomes import play, record, validate_search


def source(row):
    with (CORE / row['source']).open() as stream:
        for _ in range(row['game']):
            game = chess.pgn.read_game(stream)
    if not game or game.errors:
        raise ValueError('Invalid archive')
    b = game.board()
    for mv in list(game.mainline_moves())[:row['ply']]:
        b.push(mv)
    if b.fen() != row['fen'] or b.turn != chess.WHITE:
        raise ValueError('Unexpected exercise')
    return b


def check(args):
    start, nodes, label, binary, ref = args
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve())))
                   for p in (binary, ref)]
        configure(engines[0])
        configure(engines[1], True)
        result = play(engines, start, 0, chess.engine.Limit(nodes=nodes))
    validate_search(result, len(result['moves'].split()))
    first = start.san(start.parse_uci(result['moves'].split()[0]))
    game = chess.pgn.read_game(io.StringIO(record(start, 14, label, result)))
    if game is None or game.errors:
        raise ValueError('Invalid PGN')
    game.headers['NodesPerMove'] = str(nodes)
    print(nodes, len(start.move_stack), label, first, result['score'], result['termination'], flush=True)
    return dict(limit=nodes, prefix=len(start.move_stack), version=label, first=first, **result), str(game)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('paths', nargs=3, type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    archive = json.loads((HERE / 'archives.json').read_text())
    hashes = list(map(digest, args.paths))
    if hashes != archive['sha256'] or hashes[2] != STOCKFISH:
        raise ValueError('Unexpected engines')
    history = source(archive['positions'][13])
    diagram = chess.Board(history.fen())
    cases = [(diagram, 10_000), (diagram, 50_000), (history, 20_000)]
    tasks = [(b, n, label, exe, args.paths[2]) for b, n in cases
             for label, exe in zip(['prior', 'trial'], args.paths[:2], strict=True)]
    with ThreadPoolExecutor(4) as pool:
        results, games = zip(*pool.map(check, tasks), strict=True)
    data = dict(sha256=hashes, reference=archive['reference'], start=history.fen(), games=results)
    args.output.with_suffix('.json').write_text(json.dumps(data, indent=2) + '\n')
    args.output.with_suffix('.pgn').write_text('\n\n'.join(games) + '\n')
