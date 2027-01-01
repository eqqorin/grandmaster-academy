"""Recheck the first disagreement of each changed game with its actual history."""
from argparse import ArgumentParser
from pathlib import Path
import json

import chess
import chess.engine

from swing import HERE, STOCKFISH, configure, digest, score


def changes(ref, directory):
    header, *rows, end = map(json.loads, (directory / 'matched.jsonl').read_text().splitlines())
    if not end['complete'] or header['sha256'][2] != STOCKFISH:
        raise ValueError('Expected a complete comparison')
    for a, b in zip(rows[::2], rows[1::2], strict=True):
        for g, h in zip(a['games'], b['games'], strict=True):
            if g['moves'] == h['moves']:
                continue
            board = chess.Board(a['start']['fen'])
            for ply, (m, n) in enumerate(zip(g['moves'].split(), h['moves'].split()), 1):
                if m == n:
                    board.push_uci(m)
                    continue
                if board.turn != (g['white'] == 0):
                    raise ValueError('Reference diverged before the engines')
                nodes = 1_000_000
                row = dict(diagram=a['index'] + 1, ply=ply, fen=board.fen(), nodes=nodes,
                           best=score(ref, board, nodes, board.turn))
                for name, token, game in [('prior', m, g), ('candidate', n, h)]:
                    mv = board.parse_uci(token)
                    row[name] = dict(move=board.san(mv), result=game['score'],
                                     **score(ref, board, nodes, board.turn, mv))
                yield row
                break
            else:
                raise ValueError('Game ended without different moves')


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('binary', type=Path)
    parser.add_argument('--directory', type=Path, default=HERE)
    args = parser.parse_args()
    if digest(args.binary) != STOCKFISH:
        raise ValueError('Expected Stockfish 19')
    with chess.engine.SimpleEngine.popen_uci(str(args.binary.resolve())) as ref:
        configure(ref, True)
        for row in changes(ref, args.directory):
            print(json.dumps(row), flush=True)
