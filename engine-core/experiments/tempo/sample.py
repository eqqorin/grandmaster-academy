"""Withhold one pawn-capture decision per opening. Alternate sides to move."""
import json
from pathlib import Path
import chess
import chess.pgn

HERE = Path(__file__).resolve().parent
CORE = HERE.parents[1]


def eligible(b):
    return bool(b.castling_rights and b.occupied.bit_count() >= 26
                and all(b.pieces(chess.QUEEN, side) and len(b.pieces(chess.ROOK, side)) == 2
                        for side in chess.COLORS))


def board(row):
    b = chess.Board()
    for token in row['moves'].split():
        b.push_uci(token)
    if b.fen() != row['fen'] or b.is_check() or not eligible(b):
        raise ValueError('Wrong position or history')
    return b


def key(fen):
    return ' '.join(fen.split()[:4])


def select():
    prior = HERE.parent / 'king_defense'
    seen = {key(r['fen']) for r in json.loads((prior / 'positions.json').read_text())}
    seen.update(key(r[1]) for r in json.loads((CORE.parent / 'assets/problems.json').read_text()))
    for name in ('duel', 'repeat'):
        for g in json.loads((prior / (name + '.json')).read_text())['games']:
            b = chess.Board()
            for token in g['moves'].split():
                b.push_uci(token)
                seen.add(key(b.fen()))
    pools = {c: [] for c in chess.COLORS}
    with (CORE / 'book/balanced8.pgn').open() as stream:
        number = 0
        while g := chess.pgn.read_game(stream):
            number += 1
            b = g.board()
            if g.errors or b.fen() != chess.STARTING_FEN:
                raise ValueError('Invalid opening')
            for move in g.mainline_moves():
                captured = b.is_capture(move) and b.piece_type_at(move.from_square) == chess.PAWN
                b.push(move)
                if (not captured or not eligible(b) or b.is_check() or b.is_game_over()
                        or key(b.fen()) in seen or len(pools[b.turn]) >= 32):
                    continue
                seen.add(key(b.fen()))
                pools[b.turn].append(dict(game=number, fen=b.fen(),
                                          moves=' '.join(m.uci() for m in b.move_stack)))
                break
    if any(len(pool) != 32 for pool in pools.values()):
        raise ValueError({s: len(pool) for s, pool in pools.items()})
    return [r for pair in zip(*pools.values(), strict=True) for r in pair]


if __name__ == '__main__':
    rows = select()
    (HERE / 'positions.json').write_text(json.dumps(rows, indent=2) + '\n')
    print(len(rows), 'positions in', len({r['game'] for r in rows}), 'openings')
