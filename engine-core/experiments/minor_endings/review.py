"""Locate a missed continuation after the first different move in the longer replay."""
import json
from pathlib import Path
import sys

import chess.engine
import chess.pgn

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'defensive_continuations'))
from probe import STOCKFISH, check, configure, digest


def line():
    with (HERE / 'line.pgn').open() as stream:
        for _ in range(5):
            prior = chess.pgn.read_game(stream)
        trial = chess.pgn.read_game(stream)
    if prior.errors or trial.errors:
        raise ValueError('Invalid replay')
    pairs = zip(prior.mainline_moves(), trial.mainline_moves())
    first = next(i for i,(a,b) in enumerate(pairs) if a != b)
    return first, list(prior.mainline_moves())[first], trial


if __name__ == '__main__':
    sf = Path(sys.argv[1]).resolve()
    if digest(sf) != STOCKFISH:
        raise ValueError('Expected Stockfish 19')
    first, old, game = line()
    b = game.board()
    rows = []
    with chess.engine.SimpleEngine.popen_uci(str(sf), timeout=120) as engine:
        configure(engine, True)
        for i, mv in enumerate(game.mainline_moves()):
            if i >= first and b.turn:
                best = check(engine, b)
                played = best if best['move']==b.san(mv) else check(engine, b, mv)
                row = dict(ply=i, fen=b.fen(), best=best, played=played)
                if i == first:
                    row['prior'] = check(engine, b, old)
                rows.append(row)
                print(i//2+1, best['move'], best['cp'], played['move'], played['cp'],
                      file=sys.stderr, flush=True)
                if played['mate'] is not None or played['cp'] < -300 or len(rows) == 20:
                    break
            b.push(mv)
    print(json.dumps(dict(sha256=STOCKFISH, decisions=rows), indent=2))
