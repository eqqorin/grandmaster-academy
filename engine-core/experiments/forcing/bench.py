"""Paired fixed-work UCI timing with fresh games and identical search signatures."""
import json
from pathlib import Path
import resource
from statistics import median
import sys
import time

import chess.engine
from positions import HERE, previous, history, CORE
from games import digest
from audit import signature, configure


def positions():
    yield chess.Board()
    yield chess.Board('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1')
    for opening in (CORE / 'tests/openings.txt').read_text().splitlines():
        b = chess.Board()
        for move in opening.split():
            b.push_uci(move)
        yield b
    rows = previous()
    for i in (0,18,43,81,101,103):
        yield history(rows[i],'moves')


def cpu():
    usage = resource.getrusage(resource.RUSAGE_CHILDREN)
    return usage.ru_utime + usage.ru_stime


def measure(paths, rounds, nodes):
    boards = list(positions())
    samples = [[],[]]
    wall = [[],[]]
    expected = None
    for repetition in range(rounds+1):
        for side in (repetition%2, 1-repetition%2):
            begin = time.perf_counter()
            start = cpu()
            with chess.engine.SimpleEngine.popen_uci(str(paths[side].resolve()), timeout=120) as engine:
                configure(engine)
                results = [signature(engine,b,nodes) for b in boards]
                # The context manager alone initiates asynchronous shutdown.
                # Reap this child before reading cumulative child CPU time.
                engine.quit()
                if engine.returncode.result(timeout=10) != 0:
                    raise ValueError('Unexpected UCI exit')
            elapsed = cpu() - start
            duration = time.perf_counter() - begin
            if elapsed <= 0:
                raise ValueError('No child CPU time measured')
            if expected is None:
                expected = results
            if expected != results:
                raise ValueError('Move, score, PV, depth or nodes changed')
            if repetition:
                wall[side].append(round(duration*1000,3))
                samples[side].append(round(elapsed*1000,3))
    total = sum(s[2] for s in expected)
    speeds = [round(total*1000/median(ms)) for ms in samples]
    return dict(sha256=list(map(digest, paths)), positions=len(boards), requested_nodes=nodes, total_nodes=total,
                cpu_ms=samples, wall_ms=wall, median_cpu_nps=speeds,
                median_wall_nps=[round(total*1000/median(ms)) for ms in wall],
                median_paired_cpu_change_pct=round(100*median(a/b-1 for a,b in zip(*samples)),2))


if __name__ == '__main__':
    print(json.dumps(measure(list(map(Path,sys.argv[1:3])),int(sys.argv[3]),int(sys.argv[4])),indent=2))
