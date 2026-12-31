"""Regenerate the supplementary tactical Polyglot repertoire with python-chess."""
from pathlib import Path
import struct
from collections import Counter
import chess
from chess.polyglot import zobrist_hash

entries = Counter()
for line in (
    "e4 e5 f4 exf4 Nf3 g5 h4 g4 Ne5",
    "e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4",
    "e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3",
    "d4 Nf6 c4 c5 d5 b5 cxb5 a6",
):
    board = chess.Board()
    for san in line.split():
        move = board.parse_san(san)
        assert not board.is_castling(move) and not move.promotion
        entries[zobrist_hash(board), move.from_square * 64 + move.to_square] += 48
        board.push(move)
path = Path(__file__).resolve().parents[1] / 'book' / 'gambits.bin'
path.write_bytes(b''.join(struct.pack('>QHHI', key, code, weight, 0)
                          for (key, code), weight in sorted(entries.items())))
