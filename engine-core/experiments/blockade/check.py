"""Compare both engines on the puzzle set or eligible archived positions."""
from argparse import ArgumentParser
import json
from pathlib import Path
import sys
import chess

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'opening_decisions'))
from cases import compare, sample


def active(board):
    if board.queens or not (board.knights | board.bishops):
        return False
    for color in chess.COLORS:
        enemy = board.occupied_co[not color]
        if not enemy & board.rooks:
            continue
        ranks = 0xffffffff000000 if color else 0xffffffff00
        for sq in chess.scan_forward(board.pawns & board.occupied_co[color] & ranks
                                     & (chess.BB_FILE_A | chess.BB_FILE_H)):
            path = chess.BB_FILES[sq % 8] & (~((1 << (sq + 1)) - 1) if color else (1 << sq) - 1)
            adjacent = path << 1 if sq % 8 == 0 else path >> 1
            if not path & board.occupied and not adjacent & board.pawns & enemy:
                return True
    return False


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('paths', nargs=2, type=Path)
    parser.add_argument('--nodes', type=int, default=20_000)
    parser.add_argument('--archives', type=Path, help='Stockfish executable for historical positions')
    args = parser.parse_args()
    if args.archives:
        result = sample(args.paths, args.archives, args.nodes, active)
    else:
        result = compare(args.paths, args.nodes, selector=active, subset='blockade')
        if (result['other']['count'] != 1261 or result['blockade']['count'] != 18
                or result['other']['signatures_changed']):
            raise ValueError('Isolation or sample mismatch')
    print(json.dumps(result, indent=2))
