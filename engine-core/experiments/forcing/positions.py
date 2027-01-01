"""Take a separate set of histories from older games with multiple checking pieces."""
import json
from pathlib import Path
import random
import sys

import chess
import chess.pgn

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'discoveries'))
from games import history
from sample import applies, CORE


def key(b):
    return ' '.join(b.fen().split()[:4])


def sources(b):
    return {m.from_square for m in b.legal_moves if b.gives_check(m)}


def previous():
    return [row for name in ('archive', 'fresh') for row in
            json.loads((HERE.parent / 'discoveries' / (name+'.json')).read_text())['groups']['discoveries']]


def collect():
    rows = []
    seen = {key(chess.Board(row['fen'])) for row in previous()}
    for path in sorted(HERE.parent.glob('*/*.pgn')):
        if path.parent.name in ('forcing', 'discoveries', 'development'):
            continue
        with path.open() as stream:
            number = 0
            while game := chess.pgn.read_game(stream):
                number += 1
                b = game.board()
                if game.errors or b.fen() != chess.STARTING_FEN:
                    continue
                for move in game.mainline_moves():
                    king = b.king(not b.turn)
                    sliders = (b.queens | b.rooks | b.bishops) & b.occupied_co[b.turn]
                    rays = chess.BB_DIAG_ATTACKS[king][0] | chess.BB_RANK_ATTACKS[king][0] | chess.BB_FILE_ATTACKS[king][0]
                    if (rays & sliders and b.occupied_co[b.turn] & (b.bishops | b.knights) & rays
                            and key(b) not in seen and applies(b) and len(sources(b)) > 1
                            and not b.is_game_over() and not b.is_repetition(3)):
                        seen.add(key(b))
                        rows.append(dict(source=str(path.relative_to(CORE)), game=number, ply=b.ply(),
                                         fen=b.fen(), moves=' '.join(m.uci() for m in b.move_stack)))
                        break
                    b.push(move)
    random.Random(511).shuffle(rows)
    return rows[:64]


if __name__ == '__main__':
    rows = collect()
    print(len(rows))
    (HERE / 'positions.json').write_text(json.dumps(rows, indent=2)+'\n')
