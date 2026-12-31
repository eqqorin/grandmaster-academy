"""Compare full root move sets and counts from the Rust example and Stockfish."""
import argparse
import json
from pathlib import Path
import re
import subprocess

import chess

POSITIONS = [
    ('start', 6, chess.STARTING_FEN),
    ('kiwipete', 5, 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'),
    ('rook ending', 5, '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'),
    ('promotion', 4, 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8'),
    ('en passant rank pin', 5, '4k3/8/8/r4pPK/8/8/8/8 w - f6 0 2'),
    ('en passant black', 5, '8/8/8/8/R4Ppk/8/8/4K3 b - f3 0 2'),
    ('en passant evasion', 5, '4k3/8/8/3pP3/4K3/8/8/8 w - d6 0 2'),
    ('en passant diagonal pin', 5, 'k7/8/4b3/3pP3/8/1K6/8/8 w - d6 0 2'),
    ('castle into check', 5, 'k5r1/8/8/8/8/8/8/4K2R w K - 0 1'),
    ('black underpromotions', 5, '4k3/8/8/8/8/8/7p/4K1R1 b - - 0 1'),
]


def counts(cmd, commands=None):
    output = subprocess.run(cmd, text=True, input=commands, capture_output=True,
                            check=True, timeout=120).stdout
    entries = re.findall(r'^([a-h][1-8][a-h][1-8][nbrq]?): (\d+)$', output, re.M)
    result = {move: int(value) for move, value in entries}
    if (not result or len(result) != len(entries)
            or re.findall(r'^Nodes searched: (\d+)$', output, re.M) != [str(sum(result.values()))]):
        raise ValueError('Invalid divide output', output)
    return result


def compare(binary, reference):
    report = []
    for name, depth, fen in POSITIONS:
        board = chess.Board(fen)
        if not board.is_valid():
            raise ValueError('Invalid FEN', fen)
        ours = counts([binary, str(depth), fen])
        theirs = counts([reference], f'position fen {fen}\ngo perft {depth}\nquit\n')
        legal = {m.uci() for m in board.legal_moves}
        for move in sorted(legal | ours.keys() | theirs.keys()):
            if move not in legal or move not in ours or ours[move] != theirs.get(move):
                raise ValueError(name, fen, move, ours.get(move), theirs.get(move))
        report.append(dict(position=name, depth=depth, roots=len(ours), nodes=sum(ours.values())))
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('divide', type=Path)
    parser.add_argument('stockfish', type=Path)
    args = parser.parse_args()
    print(json.dumps(compare(args.divide.resolve(), args.stockfish.resolve()), indent=2))
