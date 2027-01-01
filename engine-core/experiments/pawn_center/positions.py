"""Choose disjoint opening roots from played prefixes before running either engine."""
import json
import sys
from pathlib import Path

import chess
import chess.pgn

HERE = Path(__file__).resolve().parent
CORE = HERE.parents[1]


def applies(b):
    if b.occupied.bit_count() < 28 or not b.castling_rights:
        return False
    pair = False
    for side,home in ((chess.WHITE,chess.BB_RANK_1),(chess.BLACK,chess.BB_RANK_8)):
        us = b.occupied_co[side]
        if not (us & b.queens and (us & b.rooks).bit_count() == 2 and us & (b.knights | b.bishops) & home):
            return False
        center = us & b.pawns & (chess.BB_RANK_4 | chess.BB_RANK_5)
        if center & chess.BB_FILE_D and center & chess.BB_FILE_E:
            pair = True
    return pair


def board(row):
    b = chess.Board()
    for token in row['moves'].split():
        b.push_uci(token)
    if b.fen() != row['fen'] or not applies(b):
        raise ValueError('Unexpected history or applicability')
    return b


def key(fen):
    return ' '.join(fen.split()[:4])


def sample():
    rows = []
    seen = {key(r['fen']) for r in json.loads((HERE / 'baseline.json').read_text())['records']}
    for source in ('book/balanced8.pgn','experiments/forks/development.pgn'):
        with (CORE / source).open() as f:
            game_id = 0
            while g := chess.pgn.read_game(f):
                game_id += 1
                b = g.board()
                if g.errors or b.fen() != chess.STARTING_FEN:
                    raise ValueError('Malformed PGN')
                for m in g.mainline_moves():
                    b.push(m)
                    if not 5 <= b.ply() <= 14 or b.turn != (len(rows)%2 == 1):
                        continue
                    if key(b.fen()) not in seen and applies(b) and not b.is_check() and not b.is_game_over():
                        seen.add(key(b.fen()))
                        rows.append(dict(source=source,game=game_id,fen=b.fen(),
                                         moves=' '.join(m.uci() for m in b.move_stack)))
                        if len(rows)==64:
                            return rows
                        break
    return rows


if __name__ == '__main__':
    rows = sample()
    print(len(rows),sum(r['source'].startswith('book/') for r in rows))
    if len(rows)==64:
        (HERE / 'positions.json').write_text(json.dumps(rows,indent=2)+'\n')
