"""Build a local 16-ply PGN suite from the site's attributed masters archive."""
import json
import os
from pathlib import Path
import random
import sys
import chess
import chess.engine
import chess.pgn

ROOT = Path(__file__).resolve().parents[2]
# The optional offline labeler is installed on the training host only.
SF = os.environ.get("GMA_TEACHER_UCI") or "stockfish"


def build(dest, count=256):
    rng = random.Random(909)
    starts = set()
    lines = []
    for n in rng.sample(range(120), 12):
        data = json.loads((ROOT / f'assets/masters142/games-{n}.json').read_text())
        lines.extend(row[0].split()[:16] for row in data)
    rng.shuffle(lines)
    accepted = []
    with chess.engine.SimpleEngine.popen_uci(SF, timeout=60) as sf:
        for line in lines:
            if len(line) != 16:
                continue
            board = chess.Board()
            try:
                for move in line:
                    board.push_san(move)
            except ValueError:
                continue
            key = board.board_fen()
            if key in starts or board.is_check() or board.is_game_over():
                continue
            starts.add(key)
            info = sf.analyse(board, chess.engine.Limit(depth=10), game=object())
            score = info['score'].white().score()
            if score is None or abs(score) > 35:
                continue
            game = chess.pgn.Game.from_board(board)
            game.headers['Event'] = 'GM Academy balanced openings'
            game.headers['Round'] = str(len(accepted) + 1)
            game.headers['WhiteCP'] = str(score)
            accepted.append(str(game))
            if len(accepted) == count:
                break
    if len(accepted) != count:
        raise RuntimeError('Not enough balanced openings')
    dest.write_text('\n\n'.join(accepted)+'\n')


def validate(path):
    seen = set()
    with path.open() as stream:
        while (game := chess.pgn.read_game(stream)) is not None:
            board = game.end().board()
            if (game.errors or game.board().fen() != chess.STARTING_FEN or
                    len(board.move_stack) != 16 or board.is_game_over() or board.is_check() or
                    board.board_fen() in seen or abs(int(game.headers['WhiteCP'])) > 35):
                raise ValueError('Bad opening')
            seen.add(board.board_fen())
    if len(seen) < 256:
        raise ValueError('Incomplete opening suite')
    print(f'{len(seen)} legal, distinct eight-move openings')


if __name__ == '__main__':
    path = ROOT/'engine-core/book/balanced8.pgn'
    if '--build' in sys.argv:
        build(path)
    validate(path)
