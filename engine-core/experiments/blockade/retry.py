"""Replay from move 24 and test continuity from move 20."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine
import chess.pgn

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'opening_decisions'))
from outcomes import play, record, validate_search
from diagnose import configure, digest, STOCKFISH


def run(job):
    index, ply, nodes, label, path, sf = job
    with (HERE.parent / 'opening_decisions/retry.pgn').open() as stream:
        chess.pgn.read_game(stream)
        game = chess.pgn.read_game(stream)
    board = game.board()
    for move in list(game.mainline_moves())[:ply]:
        board.push(move)
    if ply == 46 and board.fen() != '5rk1/2b2b1p/2p5/p4p2/8/2P1B2P/3N1PP1/4R1K1 w - - 0 24':
        raise ValueError('Wrong source game')
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve())))
                   for p in (path, sf)]
        configure(engines[0])
        configure(engines[1], True)
        result = play(engines, board, 0, chess.engine.Limit(nodes=nodes))
    validate_search(result, len(result['moves'].split()))
    pgn = record(board, index, label, result).replace('NodesPerMove "20000"', f'NodesPerMove "{nodes}"')
    print(index, ply, nodes, label, result['moves'][:46], result['score'], result['termination'], flush=True)
    return dict(ply=ply, budget=nodes, version=label, **result), pgn


if __name__ == '__main__':
    prior, trial, ref = map(Path, sys.argv[1:])
    hashes = list(map(digest, [prior, trial, ref]))
    if hashes[-1] != STOCKFISH:
        raise ValueError('Expected Stockfish 19')
    jobs = []
    for ply, nodes in [(46, 20000), (38, 20000), (46, 10000), (46, 50000), (46, 100000)]:
        for label, path in [('prior', prior), ('trial', trial)]:
            jobs.append((len(jobs)+1, ply, nodes, label, path, ref))
    with ThreadPoolExecutor(3) as pool:
        results, games = zip(*pool.map(run, jobs), strict=True)
    (HERE / 'retry.pgn').write_text('\n\n'.join(games) + '\n')
    (HERE / 'retry.json').write_text(json.dumps(dict(sha256=hashes, games=results), indent=2) + '\n')
