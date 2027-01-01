"""Measure the advantage that appeared in the drawn replay."""
import json
from pathlib import Path
import sys
import chess.engine
import chess.pgn
from probe import HERE, STOCKFISH, check, configure, digest


def drawn():
    with (HERE / 'line.pgn').open() as stream:
        for _ in range(4):
            game = chess.pgn.read_game(stream)
    if game.errors or game.headers['Termination'] != 'FIFTY_MOVES':
        raise ValueError('Unexpected game')
    return game


if __name__ == '__main__':
    path = Path(sys.argv[1]).resolve()
    if digest(path) != STOCKFISH:
        raise ValueError('Wrong reference')
    game = drawn()
    board = game.board()
    rows = []
    with chess.engine.SimpleEngine.popen_uci(str(path), timeout=120) as sf:
        configure(sf, True)
        for i, move in enumerate(game.mainline_moves()):
            if i >= 116:
                break
            if i >= 56 and board.turn:
                best = check(sf, board)
                played = best if best['move'] == board.san(move) else check(sf, board, move)
                rows.append(dict(ply=i, fen=board.fen(), best=best, played=played))
                print(i, best['move'], best['cp'], played['move'], played['cp'], flush=True, file=sys.stderr)
            board.push(move)
    print(json.dumps(dict(sha256=STOCKFISH, decisions=rows), indent=2))
