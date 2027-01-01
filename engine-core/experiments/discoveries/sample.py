"""Identify quiet discovered checks independently of the Rust search."""
import json
from pathlib import Path
import random
import sys

import chess
import chess.pgn

HERE = Path(__file__).resolve().parent
CORE = HERE.parents[1]
sys.path.insert(0, str(HERE.parent / 'minor_endings'))
from audit import compare, screen


def discoveries(board):
    for move in board.generate_legal_moves():
        if move.promotion or board.is_capture(move) or board.is_castling(move):
            continue
        board.push(move)
        other = board.checkers_mask() & ~chess.BB_SQUARES[move.to_square]
        board.pop()
        if other:
            yield move


def applies(board):
    return any(board.piece_type_at(m.from_square) in (chess.BISHOP, chess.KNIGHT)
               for m in discoveries(board))


def sample(fresh=False):
    rows = []
    seen = set()
    if fresh:
        original = json.loads((HERE / 'archive.json').read_text())['groups']['discoveries']
        seen.update(' '.join(row['fen'].split()[:4]) for row in original)
        examples = json.loads((HERE.parent / 'development/original.json').read_text())
        seen.update(' '.join(row['fen'].split()[:4]) for row in examples['records'])
    for path in sorted(HERE.parent.glob('*/*.pgn')):
        if path.parent in (HERE, HERE.parent / 'development') or path == HERE.parent / 'queen_forks/normal.pgn':
            continue
        with path.open() as stream:
            number = 0
            while game := chess.pgn.read_game(stream):
                number += 1
                if fresh:
                    if any('stockfish' in game.headers[c].lower() for c in ('White', 'Black')):
                        continue
                elif not any(game.headers[color].startswith('Stockfish 19') for color in ('White', 'Black')):
                    continue
                b = game.board()
                if game.errors or b.fen() != chess.STARTING_FEN:
                    continue
                for played in game.mainline_moves():
                    # A slider directly behind a friendly blocker must exist.
                    king = b.king(not b.turn)
                    sliders = (b.queens | b.rooks | b.bishops) & b.occupied_co[b.turn]
                    if (chess.BB_DIAG_ATTACKS[king][0] | chess.BB_RANK_ATTACKS[king][0] |
                            chess.BB_FILE_ATTACKS[king][0]) & sliders:
                        key = ' '.join(b.fen().split()[:4])
                        if key not in seen and (moves := list(discoveries(b))) and b.legal_moves.count() > 1:
                            if (not fresh or applies(b)) and not b.is_game_over() and not b.is_repetition(3):
                                seen.add(key)
                                rows.append(dict(source=str(path.relative_to(CORE)), game=number,
                                                 ply=b.ply(), fen=b.fen(),
                                                 moves=' '.join(m.uci() for m in b.move_stack),
                                                 discoveries=[b.san(m) for m in moves]))
                                break
                    b.push(played)
    random.Random(317).shuffle(rows)
    return {'discoveries': rows[:64]}


if __name__ == '__main__':
    group = sys.argv[1]
    if group in ('sample', 'fresh'):
        data = sample(group == 'fresh')
    else:
        paths = list(map(Path, sys.argv[2:4]))
        if group == 'archive':
            data = screen(paths, Path(sys.argv[4]), Path(sys.argv[5]))
        else:
            data = compare(paths, int(group), selector=applies, subset='discoveries')
            if data['other']['signatures_changed']:
                raise ValueError('Search changed outside the stated condition')
    print(json.dumps(data, indent=2))
