"""Find quiet knight discoveries with a second piece under attack."""
import json
from pathlib import Path
import random

import chess
import chess.pgn

HERE = Path(__file__).resolve().parent
CORE = HERE.parents[1]


def candidates(b):
    us = b.occupied_co[b.turn]
    them = b.occupied_co[not b.turn]
    targets = them & ~(b.kings | b.pawns)
    if not targets or not (us & b.knights):
        return
    king = b.king(not b.turn)
    rays = (chess.BB_RANK_ATTACKS[king][0] | chess.BB_FILE_ATTACKS[king][0]
            | chess.BB_DIAG_ATTACKS[king][0])
    sources = rays & us & b.knights
    if not sources or not rays & us & (b.bishops | b.queens | b.rooks):
        return
    for m in b.generate_legal_moves(from_mask=sources, to_mask=~b.occupied):
        if not chess.BB_KNIGHT_ATTACKS[m.to_square] & targets:
            continue
        b.push(m)
        stationary = b.checkers_mask() & ~chess.BB_SQUARES[m.to_square]
        b.pop()
        if stationary:
            yield m


def eligible(b):
    return any(candidates(b))


def board(row):
    b = chess.Board()
    for token in row['moves'].split():
        b.push_uci(token)
    choices = sorted(m.uci() for m in candidates(b))
    if b.fen() != row['fen'] or not choices or choices != row['choices']:
        raise ValueError('Invalid history or candidate list')
    return b


def key(fen):
    return ' '.join(fen.split()[:4])


def select():
    seen = {key(row[1]) for row in json.loads((CORE.parent/'assets/problems.json').read_text())}
    for tag in ('archive', 'fresh'):
        source = HERE.parent / 'discoveries' / (tag + '.json')
        seen.update(key(r['fen']) for r in json.loads(source.read_text())['groups']['discoveries'])
    rows = []
    for path in sorted(HERE.parent.glob('*/*.pgn')):
        if path.parent in (HERE, HERE.parent / 'discoveries'):
            continue
        with path.open() as stream:
            number = 0
            while g := chess.pgn.read_game(stream):
                number += 1
                b = g.board()
                if g.errors or b.fen() != chess.STARTING_FEN:
                    continue
                for move in g.mainline_moves():
                    b.push(move)
                    choices = sorted(m.uci() for m in candidates(b))
                    if (not choices or key(b.fen()) in seen or b.is_game_over()
                            or b.is_repetition(3) or b.is_fifty_moves() or b.legal_moves.count() < 2):
                        continue
                    seen.add(key(b.fen()))
                    rows.append(dict(source=str(path.relative_to(CORE)), game=number,
                                     moves=' '.join(m.uci() for m in b.move_stack),
                                     fen=b.fen(), choices=choices))
                    break
    random.Random(317).shuffle(rows)
    return rows


if __name__ == '__main__':
    sample = select()
    print(len(sample), 'distinct histories')
    (HERE/'positions.json').write_text(json.dumps(sample[:64], indent=2) + '\n')
