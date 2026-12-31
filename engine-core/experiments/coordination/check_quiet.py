"""Independently solve a deterministic sample, then exercise regular UCI search."""
from argparse import ArgumentParser
from collections import Counter
from contextlib import ExitStack
import hashlib
import json
from pathlib import Path
import random
import sys

import chess
import chess.engine

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
from gauntlet import configure, digest


def board(squares):
    pos = chess.Board(None)
    if len(squares) != 5 or len(set(squares)) != 5 or max(squares) > 63:
        raise ValueError('Malformed board')
    for sq, piece in zip(squares, 'kKQPp', strict=True):
        pos.set_piece_at(sq, chess.Piece.from_symbol(piece))
    if not pos.is_valid() or pos.is_check():
        raise ValueError('Illegal start or check')
    return pos


def forces(pos, move):
    # A direct mate is separately disqualifying. Stalemate is never a win.
    child = pos.copy(stack=False)
    child.push(move)
    replies = list(child.legal_moves)
    if not replies:
        return -1 if child.is_check() else 0
    for reply in replies:
        child.push(reply)
        for finish in child.legal_moves:
            child.push(finish)
            mate = child.is_checkmate()
            child.pop()
            if mate:
                break
        else:
            return 0
        child.pop()
    return len(replies)


def decode(record):
    if len(record) != 10:
        raise ValueError('Incorrect record size')
    pos = board(record[:5])
    results = [(mv, n) for mv in pos.legal_moves if (n := forces(pos, mv))]
    if len(results) != 1:
        raise ValueError('Nonunique answer')
    mv, n = results[0]
    if (n <= 0 or pos.gives_check(mv) or pos.is_capture(mv) or mv.promotion or
            mv.uci().encode() != record[5:9] or n != record[9]):
        raise ValueError('Nonquiet move, wrong key or reply count')
    return pos, mv


def select(data, size, seed):
    if not data or len(data) % 10 or size < 1:
        raise ValueError('Malformed input or invalid sample size')
    groups = {}
    previous = b''
    counts = Counter()
    for i in range(0, len(data), 10):
        row = data[i:i+10]
        bk, wk, wq, wp, bp = row[:5]
        key = bytes([wk, bk, wq, wp, bp])
        if (key <= previous or len(set(key)) != 5 or not 56 <= bk <= 59 or
                not 40 <= wk <= 46 or wq > 63 or not 8 <= wp < 48 or not 8 <= bp < 56
                or abs(bk % 8 - wk % 8) > 3 or not 1 <= row[9] <= 20):
            raise ValueError('Unexpected, unordered or duplicate key')
        previous = key
        counts[row[9]] += 1
        groups.setdefault(row[:3], []).append(row)
    rng = random.Random(seed)
    sample = [rng.choice(group) for group in rng.sample(list(groups.values()), size)]
    return counts, len(groups), sample


def check(stream, binaries, size, seed):
    data = stream.read_bytes()
    counts, groups, records = select(data, size, seed)
    limits = [500, 4000, 10000]
    totals = [dict(binary=digest(binary), key=[0]*3, mate_in_two=[0]*3) for binary in binaries]
    cases = []
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()), timeout=90))
                   for p in binaries]
        for e in engines:
            configure(e)
        for record in records:
            b, mv = decode(record)
            samples = []
            for engine, stats in zip(engines, totals, strict=True):
                choices = []
                for i, limit in enumerate(limits):
                    info = engine.analyse(b, chess.engine.Limit(nodes=limit), game=object())
                    pv = info['pv']
                    if not pv or not 0 < info['nodes'] <= limit:
                        raise ValueError('Incomplete result')
                    end = b.copy()
                    for move in pv:
                        if not end.is_legal(move):
                            raise ValueError('Illegal variation')
                        end.push(move)
                    choices.append(b.san(pv[0]))
                    stats['key'][i] += pv[0] == mv
                    if info['score'].relative.mate() == 2:
                        if pv[0] != mv or len(pv) != 3 or not end.is_checkmate():
                            raise ValueError('False mate in two')
                        stats['mate_in_two'][i] += 1
                samples.append(choices)
            if len(cases) < 10 and any(s[-1] != b.san(mv) for s in samples):
                cases.append(dict(fen=b.fen(), key=b.san(mv), moves=samples))
    return dict(records=len(data)//10, stream=digest(stream), by_replies=dict(sorted(counts.items())),
                groups=groups, seed=seed, sample=size, sample_sha256=hashlib.sha256(b''.join(records)).hexdigest(),
                limits=limits, scores=totals, first_missed_keys=cases)


if __name__ == '__main__':
    p = ArgumentParser(description=__doc__)
    p.add_argument('stream', type=Path)
    p.add_argument('binary', type=Path, nargs='+')
    p.add_argument('--sample', type=int, default=384)
    p.add_argument('--seed', type=int, default=46219)
    args = p.parse_args()
    print(json.dumps(check(args.stream, args.binary, args.sample, args.seed), indent=2))
