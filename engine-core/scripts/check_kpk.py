"""Offline exhaustive comparison of the generated pawn table with local Syzygy."""
import argparse
from pathlib import Path

import chess
import chess.syzygy


def verify(path, reference):
    data = path.read_bytes()
    if len(data) != 24 * 8192:
        raise ValueError('Unexpected KPK table size')
    board = chess.Board.empty()
    checked = wins = 0
    with chess.syzygy.open_tablebase(str(reference)) as tb:
        for index, distance in enumerate(data):
            state, them = divmod(index, 64)
            state, us = divmod(state, 64)
            pawn, defending = divmod(state, 2)
            pawn = chess.square(pawn % 4, 1 + pawn // 4)
            if (pawn in (us, them) or chess.square_distance(us, them) <= 1 or
                    (not defending and chess.BB_PAWN_ATTACKS[chess.WHITE][pawn] & (1 << them))):
                if distance:
                    raise ValueError(f'Nonzero entry in illegal slot {index}')
                continue
            board.clear_board()
            board.set_piece_at(pawn, chess.Piece(chess.PAWN, chess.WHITE))
            board.set_piece_at(us, chess.Piece(chess.KING, chess.WHITE))
            board.set_piece_at(them, chess.Piece(chess.KING, chess.BLACK))
            board.turn = not defending
            actual = -distance if defending else distance
            expected = tb.probe_dtz(board)
            if actual != expected:
                raise ValueError(f'{board.fen()} expected {expected}, got {actual}')
            checked += 1
            wins += int(distance != 0)
    print(f'{checked} legal symmetry classes verified, {wins} pawn wins, {checked-wins} draws')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('table', type=Path, help='kpk.bin from Cargo build output')
    parser.add_argument('reference', type=Path, help='Directory with KPvK.rtbw and KPvK.rtbz')
    args = parser.parse_args()
    verify(args.table, args.reference)
