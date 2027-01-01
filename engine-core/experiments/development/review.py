"""Compare Crownforge's first 16 decisions in each unseeded game with Stockfish."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import sys

import chess.engine
import chess.pgn

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'opening_decisions'))
from diagnose import STOCKFISH, analyze, configure, digest


def cases():
    with (HERE.parent / 'queen_forks/normal.pgn').open() as f:
        for index in (1, 2):
            game = chess.pgn.read_game(f)
            if game.errors or game.headers['ReplayedPlies'] != '0':
                raise ValueError('Expected clean unseeded games')
            board = game.board()
            for i, move in enumerate(game.mainline_moves()):
                if i >= 32:
                    break
                if game.headers['White' if board.turn else 'Black'] == 'Crownforge trial':
                    yield index, board.copy(), move
                board.push(move)


def evaluate(job):
    index, b, actual = job
    with chess.engine.SimpleEngine.popen_uci(str(binary.resolve()), timeout=120) as ref:
        configure(ref, True)
        score, best = analyze(ref, b, nodes)
        played, line = (score, best) if actual == best[0] else analyze(ref, b, nodes, actual)
    print(index, b.fullmove_number, b.san(actual), played, b.san(best[0]), score,
          score - played, file=sys.stderr, flush=True)
    return dict(game=index, ply=b.ply(), fen=b.fen(), played=b.san(actual), cp=played,
                best=b.san(best[0]), best_cp=score, loss=score-played,
                played_line=b.variation_san(line[:10]), best_line=b.variation_san(best[:10]))


if __name__ == '__main__':
    binary, nodes = Path(sys.argv[1]), int(sys.argv[2])
    if digest(binary) != STOCKFISH:
        raise ValueError('Expected Stockfish 19')
    with ThreadPoolExecutor(5) as pool:
        rows = list(pool.map(evaluate, cases()))
    print(json.dumps(dict(sha256=STOCKFISH, nodes=nodes, decisions=rows), indent=2))
