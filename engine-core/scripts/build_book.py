#!/usr/bin/env python3
"""Produce sorted standard Polyglot records from curated lines or PGN mainlines."""
import argparse
from collections import Counter
from pathlib import Path
import struct

import chess
import chess.pgn
import chess.polyglot as poly

BOOK = Path(__file__).resolve().parents[1] / "book"
# Relative weights are preferences, not game statistics. 8 to 12 moves per side.
LINES = [
    (14, "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7 Nbd2 Bb7 Bc2 Re8"),
    (9, "e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8"),
    (12, "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 Bb3 Ba7 Nbd2 h6"),
    (6, "e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Bc4 O-O O-O Bb6"),
    (5, "e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Bd6 O-O O-O c4 c6"),
    (13, "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O Nbd7 g4 b5 g5 b4"),
    (9, "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6 Bc4 Bd7 O-O-O Rc8"),
    (9, "e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5 Bxf6 gxf6"),
    (6, "e4 c5 Nf3 Nc6 Bb5 g6 Bxc6 dxc6 d3 Bg7 h3 Nf6 Nc3 Nd7 Be3 O-O"),
    (7, "e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7 Be3 a6 Qd2 Nf6 O-O-O Bb4"),
    (12, "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3 e6"),
    (9, "e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 cxd4 Nxd4 Ne7 O-O Nbc6"),
    (12, "e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Qg4 Qc7 Qxg7 Rg8 Qxh7 cxd4"),
    (9, "e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 Nh6 b4 cxd4 cxd4 Nf5"),
    (16, "d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7 Rc1 c6 Bd3 dxc4 Bxc4 Nd5"),
    (12, "d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O O-O Qe2 Nbd7"),
    (9, "d4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6 Qe2 b5 Bb3 Bb7"),
    (10, "d4 d5 Nf3 Nf6 Bf4 e6 e3 c5 c3 Nc6 Nbd2 Bd6 Bg3 O-O Bd3 b6"),
    (15, "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 f3 f5 g4 Nf6 h4 fxg4"),
    (12, "d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Bc4 c5 Ne2 Nc6 Be3 O-O"),
    (15, "d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O Nc6 a3 Bxc3 bxc3 dxc4 Bxc4 Qc7"),
    (10, "d4 Nf6 c4 e6 Nf3 d5 g3 Be7 Bg2 O-O O-O dxc4 Qc2 a6 Qxc4 b5 Qc2 Bb7"),
    (8, "d4 Nf6 c4 e6 Nf3 b6 g3 Ba6 b3 Bb4+ Bd2 Be7 Bg2 c6 Bc3 d5"),
    (12, "c4 e5 Nc3 Nf6 Nf3 Nc6 g3 Bb4 Bg2 O-O O-O e4 Ng5 Bxc3 bxc3 Re8"),
    (10, "c4 c5 Nf3 Nf6 Nc3 Nc6 g3 g6 Bg2 Bg7 O-O O-O d4 cxd4 Nxd4 Nxd4 Qxd4 d6"),
    (12, "Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7 d3 O-O Nbd2 c5 e4 Nc6 Re1 b5"),
    (9, "Nf3 Nf6 c4 g6 g3 Bg7 Bg2 O-O O-O d6 d4 Nbd7 Nc3 e5 e4 c6"),
]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pgn", nargs="*", type=Path)
    parser.add_argument("--out", type=Path, default=BOOK/"starter.bin")
    args = parser.parse_args()
    rows = Counter()

    def record(board, move, weight):
        to = move.to_square
        if board.is_castling(move):
            to = chess.square(7 if board.is_kingside_castling(move) else 0,
                              chess.square_rank(move.from_square))
        code = to | move.from_square << 6 | ((move.promotion or 1) - 1) << 12
        rows[poly.zobrist_hash(board), code] += weight
        board.push(move)

    if not args.pgn:
        for weight, text in LINES:
            board = chess.Board()
            for token in text.split():
                record(board, board.parse_san(token), weight)
    for path in args.pgn:
        with path.open(encoding="utf-8-sig") as src:
            while (game := chess.pgn.read_game(src)) is not None:
                if game.errors or game.board().fen() != chess.STARTING_FEN or game.board().chess960:
                    continue
                board = chess.Board()
                for move in game.mainline_moves():
                    if board.ply() >= 24 or not board.is_legal(move):
                        break
                    record(board, move, 1)
    if not rows:
        raise ValueError("No legal book entries")
    args.out.parent.mkdir(exist_ok=True, parents=True)
    args.out.write_bytes(b"".join(struct.pack(">QHHI", key, move, min(weight, 65535), 0)
                                  for (key, move), weight in sorted(rows.items())))
    # Standard Polyglot interoperability constants from python-chess (GPL-3.0+).
    (BOOK/"polyglot.keys").write_bytes(struct.pack(">781Q", *poly.POLYGLOT_RANDOM_ARRAY))
    print(f"{len(rows)} entries across {len(set(k for k, _ in rows))} positions")


if __name__ == "__main__":
    main()
