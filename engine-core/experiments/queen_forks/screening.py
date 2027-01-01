"""Check the queen fork and material conditions independently of Rust."""
from pathlib import Path
import json
import random
import sys

import chess
import chess.pgn

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'minor_endings'))
from audit import CORE, compare, screen


def fork(b):
    targets = (b.bishops | b.knights | b.rooks) & b.occupied_co[b.turn]
    for queen in b.pieces(chess.QUEEN, not b.turn):
        attacked = b.attacks_mask(queen) & targets
        if attacked.bit_count() >= 2:
            loose = [sq for sq in chess.scan_forward(attacked) if not b.is_attacked_by(b.turn, sq)]
            if len(loose) >= 2:
                return True
    return False


def imbalance(b):
    # Keep the broader two-piece archive sample fixed, including the regression.
    if b.queens.bit_count() != 1:
        return False
    pieces = b.bishops | b.knights | b.rooks
    queen_side = b.color_at(chess.lsb(b.queens))
    return pieces.bit_count() >= 2 and not (pieces & b.occupied_co[queen_side])


def applies(b):
    material = 5*b.rooks.bit_count() + 3*(b.bishops | b.knights).bit_count()
    return fork(b) or (imbalance(b) and material > 9)


def samples():
    groups = {'fork': [], 'imbalance': []}
    seen = set()
    for path in sorted(HERE.parent.glob('*/*.pgn')):
        if path.parent.name in ('minor_endings', HERE.name):
            continue
        with path.open() as stream:
            number = 0
            while game := chess.pgn.read_game(stream):
                number += 1
                if not any(game.headers[s].startswith('Stockfish 19') for s in ['White', 'Black']):
                    continue
                if game.errors:
                    raise ValueError(str(path))
                b = game.board()
                if b.fen() != chess.STARTING_FEN:
                    continue
                found = set()
                for move in game.mainline_moves():
                    if len(found) == 2:
                        break
                    group = 'fork' if fork(b) else 'imbalance' if imbalance(b) else None
                    if group and group not in found and b.legal_moves.count() > 1:
                        key = ' '.join(b.fen().split()[:4])
                        if key not in seen and not b.is_repetition(3) and not b.is_game_over():
                            found.add(group)
                            seen.add(key)
                            groups[group].append(dict(source=str(path.relative_to(CORE)), game=number,
                                                      ply=b.ply(), fen=b.fen(),
                                                      moves=' '.join(m.uci() for m in b.move_stack)))
                    b.push(move)
    for name, rows in groups.items():
        random.Random(317).shuffle(rows)
        groups[name] = rows[:48]
    return groups


if __name__ == '__main__':
    if sys.argv[1] == 'samples':
        data = samples()
    else:
        paths = list(map(Path, sys.argv[2:4]))
        if sys.argv[1] == 'archive':
            data = screen(paths, Path(sys.argv[4]), Path(sys.argv[5]))
        else:
            data = compare(paths, int(sys.argv[1]), selector=applies, subset='targeted')
            if data['other']['signatures_changed']:
                raise ValueError('Unrelated search result changed')
    print(json.dumps(data, indent=2))
