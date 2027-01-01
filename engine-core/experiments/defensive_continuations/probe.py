"""Compare the first disagreement and the later exchange in the archived game."""
from pathlib import Path
import json
import sys

import chess.engine
import chess.pgn

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'bitboards'))
from match import STOCKFISH, digest
from gauntlet import configure


def start(plies):
    with (HERE.parent / 'blockade/retry.pgn').open() as stream:
        chess.pgn.read_game(stream)
        game = chess.pgn.read_game(stream)
    if game.errors or game.headers['Round'] != '2':
        raise ValueError('Unexpected replay')
    b = game.board()
    for mv in list(game.mainline_moves())[:plies]:
        b.push(mv)
    return b


def check(engine, board, move=None):
    info = engine.analyse(board, chess.engine.Limit(nodes=1_000_000), game=object(),
                          root_moves=[move] if move else None)
    pv = info['pv']
    if move and pv[0] != move:
        raise ValueError('Unexpected move')
    score = info['score'].relative
    return dict(move=board.san(pv[0]), cp=score.score(), mate=score.mate(),
                depth=info['depth'], nodes=info['nodes'], pv=board.variation_san(pv[:12]))


if __name__ == '__main__':
    path = Path(sys.argv[1]).resolve()
    if digest(path) != STOCKFISH:
        raise ValueError('Expected Stockfish 19')
    rows = []
    with chess.engine.SimpleEngine.popen_uci(str(path), timeout=120) as sf:
        settings = configure(sf, True)
        for ply, moves in [(48, ['g3', 'Bd4', 'Nf3']), (58, ['Be3', 'Rxd6']), (62, ['Ra8', 'Nxd4'])]:
            b = start(ply)
            rows.append(dict(ply=ply, fen=b.fen(), best=check(sf, b),
                             forced=[check(sf, b, b.parse_san(san)) for san in moves]))
    print(json.dumps(dict(sha256=STOCKFISH, settings=settings, decisions=rows), indent=2))
