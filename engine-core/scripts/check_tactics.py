"""Independent rules check and UCI first-move test on distinct tactical geometries."""
from argparse import ArgumentParser
from collections import Counter
import json
import mmap
from pathlib import Path
import random

import chess
import chess.engine

from gauntlet import configure, digest


def decode(record):
    bk, major, attacker, wk, pawn, packed = record
    if packed >= 192 or max(record[:5]) >= 64 or len(set(record[:5])) != 5:
        raise ValueError("Invalid composition")
    piece_type = chess.ROOK if packed >= 128 else chess.KNIGHT
    kind = chess.QUEEN if packed >= 64 else chess.ROOK
    b = chess.Board(None)
    for sq, piece in zip(record[:5], [chess.KING, kind, piece_type, chess.KING, chess.PAWN]):
        b.set_piece_at(sq, chess.Piece(piece, sq in (attacker, wk, pawn)))
    if not b.is_valid() or b.is_check() or b.is_attacked_by(chess.WHITE, major):
        raise ValueError("Unexpected position")
    solutions = []
    for m in b.legal_moves:
        if m.from_square != attacker or not b.gives_check(m):
            continue
        after = b.copy(stack=False)
        after.push(m)
        take = chess.Move(m.to_square, major)
        replies = list(after.legal_moves)
        safe = bool(replies)
        for reply in replies:
            line = after.copy(stack=False)
            line.push(reply)
            if line.piece_type_at(major) != kind or not line.is_legal(take):
                safe = False
                break
            line.push(take)
            if any(move.to_square == major for move in line.legal_moves):
                safe = False
                break
        if safe:
            solutions.append(m)
    if solutions != [chess.Move(attacker, packed % 64)]:
        raise ValueError("Wrong or ambiguous key in " + b.fen())
    return b, solutions[0], chess.piece_name(kind)


def sample(stream, size, seed):
    if len(stream) % 6 or size <= 0:
        raise ValueError("Invalid stream or size")
    seen = set()
    selected = []
    rng = random.Random(seed)
    for i in rng.sample(range(len(stream)//6), min(size*20, len(stream)//6)):
        record = stream[6*i:6*i+6]
        # Same attacker, target, defending king and material form one family.
        key = (record[:3], record[-1] // 64)
        if key not in seen:
            seen.add(key)
            selected.append(record)
        if len(selected) == size:
            return selected
    raise ValueError("Too few distinct tactical families")


def check(data, binary, size, seed):
    with data.open('rb') as src, mmap.mmap(src.fileno(), 0, access=mmap.ACCESS_READ) as stream:
        records = sample(stream, size, seed)
    limits = [500, 4000]
    counts = Counter()
    hits = {k: [0, 0] for k in ("queen", "rook")}
    examples = []
    with chess.engine.SimpleEngine.popen_uci(str(binary.resolve()), timeout=60) as engine:
        configure(engine)
        for record in records:
            b, answer, kind = decode(record)
            counts[kind] += 1
            moves = []
            for j, limit in enumerate(limits):
                info = engine.analyse(b, chess.engine.Limit(nodes=limit), game=object())
                m = info["pv"][0]
                if not b.is_legal(m) or info["nodes"] > limit:
                    raise ValueError("Invalid search")
                moves.append(b.san(m))
                hits[kind][j] += m == answer
            if moves[-1] != b.san(answer) and len(examples) < 12:
                examples.append(dict(fen=b.fen(), key=b.san(answer), moves=moves))
    return dict(engine=digest(binary), stream=digest(data), seed=seed, samples=size, nodes=limits,
                checked_by_kind=dict(counts), key_matches=hits, first_misses=examples)


if __name__ == "__main__":
    p = ArgumentParser(description=__doc__)
    p.add_argument("data", type=Path)
    p.add_argument("binary", type=Path)
    p.add_argument("--sample", type=int, default=2048)
    p.add_argument("--seed", type=int, default=34122)
    args = p.parse_args()
    print(json.dumps(check(args.data, args.binary, args.sample, args.seed), indent=2))
