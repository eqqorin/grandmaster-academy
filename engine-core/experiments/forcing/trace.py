"""Re-examine the lost replay, keeping the original game history at each turn."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import sys

import chess.engine
import chess.pgn

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'discoveries'))
from games import STOCKFISH, digest
from audit import analyze, configure


def decisions():
    with (HERE.parent / 'discoveries/confirmation.pgn').open() as stream:
        for _ in range(4):
            game = chess.pgn.read_game(stream)
    if game.errors or game.headers['Black'] != 'Crownforge trial' or game.headers['ReplayedPlies'] != '73':
        raise ValueError('Wrong replay')
    board = game.board()
    for ply, move in enumerate(game.mainline_moves()):
        if 73 <= ply <= 93 and not board.turn:
            yield board.copy(), move
        board.push(move)


def study(case):
    b, played = case
    with chess.engine.SimpleEngine.popen_uci(str(sf.resolve()), timeout=120) as e:
        configure(e, True)
        cp, pv = analyze(e, b, nodes)
        value, line = (cp, pv) if played == pv[0] else analyze(e, b, nodes, played)
    return dict(turn=b.fullmove_number, best=b.san(pv[0]), cp=cp, played=b.san(played),
                played_cp=value, best_line=b.variation_san(pv[:8]), played_line=b.variation_san(line[:8]))


if __name__ == '__main__':
    sf = Path(sys.argv[1])
    nodes = 500_000
    if digest(sf) != STOCKFISH:
        raise ValueError('Unexpected Stockfish')
    with ThreadPoolExecutor(3) as pool:
        rows = list(pool.map(study, decisions()))
    print(json.dumps(dict(sha256=STOCKFISH, nodes=nodes, rows=rows), indent=2))
