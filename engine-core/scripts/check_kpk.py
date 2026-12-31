"""Offline exhaustive comparison of the generated pawn table with local Syzygy."""
import argparse
import random
from pathlib import Path

import chess
import chess.engine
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


def choices(tb, seed=317):
    # The oracle sees every legal continuation. Each sampled position must
    # offer a real choice between different win/draw/loss outcomes.
    rng = random.Random(seed)
    seen = set()
    while True:
        b = chess.Board.empty()
        pawn, us, them = rng.sample(range(64), 3)
        if not 8 <= pawn < 56:
            continue
        side = rng.choice([chess.WHITE, chess.BLACK])
        b.set_piece_at(pawn, chess.Piece(chess.PAWN, side))
        b.set_piece_at(us, chess.Piece(chess.KING, side))
        b.set_piece_at(them, chess.Piece(chess.KING, not side))
        b.turn = rng.choice([chess.WHITE, chess.BLACK])
        if not b.is_valid() or b.is_game_over() or b.fen() in seen:
            continue
        seen.add(b.fen())
        outcomes = {}
        for move in list(b.legal_moves):
            b.push(move)
            outcomes[move] = -tb.probe_wdl(b)
            b.pop()
        if len(set(outcomes.values())) > 1:
            yield b, outcomes


def compare(reference, baseline, candidate, count=200, depth=1, seed=317):
    with (
        chess.syzygy.open_tablebase(str(reference)) as tb,
        chess.engine.SimpleEngine.popen_uci(str(baseline.resolve())) as old,
        chess.engine.SimpleEngine.popen_uci(str(candidate.resolve())) as new,
    ):
        sample = choices(tb, seed)
        hits = [0, 0]
        for i in range(count):
            board, values = next(sample)
            for j, engine in enumerate([old, new]):
                reply = engine.play(board, chess.engine.Limit(depth=depth), game=i)
                hits[j] += int(values[reply.move] == max(values.values()))
        print(f'Depth {depth}, seed {seed} on {count} nontrivial pawn endings, baseline {hits[0]}, candidate {hits[1]}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('table', type=Path, help='kpk.bin from Cargo build output')
    parser.add_argument('reference', type=Path, help='Directory with KPvK.rtbw and KPvK.rtbz')
    parser.add_argument('--compare', type=Path, nargs=2, metavar=('BASELINE', 'CANDIDATE'))
    parser.add_argument('--depth', type=int, default=1)
    parser.add_argument('--seed', type=int, default=317)
    args = parser.parse_args()
    if args.depth < 1:
        parser.error('Expected a positive search depth')
    verify(args.table, args.reference)
    if args.compare:
        compare(args.reference, *args.compare, depth=args.depth, seed=args.seed)
