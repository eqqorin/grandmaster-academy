"""Replay every key and each possible reply using a second rules implementation."""
from argparse import ArgumentParser
from concurrent.futures import ProcessPoolExecutor
import json
from pathlib import Path

import chess
from check_quiet import board, digest, forces, select


def verify(data):
    replies = 0
    for i in range(0, len(data), 10):
        row = data[i:i+10]
        b = board(row[:5])
        key = b.parse_uci(row[5:9].decode('ascii'))
        if key.promotion or b.is_capture(key) or b.gives_check(key):
            raise ValueError("Expected a quiet legal key")
        n = forces(b, key)
        if n < 1 or n != row[9]:
            raise ValueError(f"Refutation or wrong reply count at {b.fen()}")
        replies += n
    return replies


def audit(stream, jobs):
    data = stream.read_bytes()
    counts, groups, _ = select(data, 1, 0)
    blocks = (data[i:i+5000] for i in range(0, len(data), 5000))
    with ProcessPoolExecutor(max_workers=jobs) as pool:
        replies = sum(pool.map(verify, blocks))
    if replies != sum(k*v for k, v in counts.items()):
        raise ValueError("Inconsistent totals")
    return dict(sha256=digest(stream), rules="python-chess", groups=groups,
                verified_keys=len(data)//10, defenses=replies)


if __name__ == '__main__':
    p = ArgumentParser(description=__doc__)
    p.add_argument('stream', type=Path)
    p.add_argument('--jobs', type=int, default=2)
    a = p.parse_args()
    print(json.dumps(audit(a.stream, a.jobs), indent=2))
