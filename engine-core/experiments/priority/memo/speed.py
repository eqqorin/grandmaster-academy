"""Paired native throughput on fixed move histories. Keep raw order and timings."""
from contextlib import ExitStack
from ctypes import CDLL, byref, c_int
import json
import os
from pathlib import Path
import re
from statistics import median
import sys
import time

import chess.pgn
from build import BASE,require,digest
HERE=Path('engine-core/experiments/rookrace').resolve()
WORK=Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'dispatch'))
from probe import Engine, check, fingerprint

LIMIT = 100000
TAG = 'rookrace-external'


def read(name):
    return json.loads((HERE / name).read_text())


def boards():
    pgn = HERE / (TAG + '.pgn')
    require(digest(pgn) == read('matches.json')[TAG]['pgn_sha256'])
    with pgn.open() as f:
        for _ in range(24):
            g = chess.pgn.read_game(f)
            require(g and not g.errors)
            white = g.headers['White'].startswith('gma-engine-')
            b = g.board()
            for move in list(g.mainline_moves())[:24 if white else 25]:
                b.push(move)
            require(b.ply() == (24 if white else 25) and b.turn == white)
            yield b
        require(chess.pgn.read_game(f) is None)


def clock(e):
    ident = c_int()
    require(CDLL(None).clock_getcpuclockid(e.p.pid, byref(ident)) == 0)
    return lambda: time.clock_gettime_ns(ident.value)


def schedule():
    for repeat in range(4):
        for index in range(24):
            first = (repeat + index) % 2
            for build in (first, 1 - first):
                yield repeat, index, build


def metadata(parent, folder):
    trial = folder / 'trial'
    log = (folder / 'build.log').read_text()
    require('warning:' not in log and 'FAILED' not in log and 'Finished `dev`' in log)
    tests = sorted(re.findall(r'^test (\S+) \.\.\. ok$', log, flags=re.M))
    require({'start', 'kiwipete'} <= set(tests))
    require(sum(map(int, re.findall(r'test result: ok\. (\d+) passed', log))) == len(tests))
    require((trial / 'parity.txt').read_bytes() == (HERE / 'parity.txt').read_bytes())
    builds = [digest(p) for p in (parent, trial / 'target/release/uci')]
    require(builds[0] == BASE and builds[0] != builds[1])
    return dict(builds=builds, tests=tests, clippy=True, parity=digest(trial / 'parity.txt'),
                wasm=digest(trial / 'wasmcheck/wasm/gma_engine_bg.wasm'),
                search=digest(trial / 'src/search.rs'), routine=digest(WORK / 'memo.rs'),
                suite=digest(WORK / 'cases.rs'), plan=digest(WORK / 'PLAN.md'))


def run(base, folder):
    require(os.sched_getaffinity(0) == {6})
    meta = metadata(base, folder)
    positions = list(boards())
    samples = []
    with ExitStack() as stack:
        engines = [stack.enter_context(Engine(p)) for p in (base, folder / 'trial/target/release/uci')]
        clocks = [clock(e) for e in engines]
        for e in engines:
            e.go(chess.Board(), 'nodes 12000')
        for repeat, i, k in schedule():
            e = engines[k]
            e.reset()
            before = clocks[k]()
            line, timing = e.go(positions[i], f'nodes {LIMIT}')
            used = clocks[k]() - before
            samples.append([repeat, i, k, line, used, timing[-1]])
    return dict(cpu=6, limit=LIMIT, inputs=fingerprint(positions), **meta, samples=samples)


def validate(record):
    positions = list(boards())
    require(record['inputs'] == fingerprint(positions))
    require(record['cpu'] == 6 and record['limit'] == LIMIT)
    require(record['routine'] == digest(WORK / 'memo.rs'))
    require(record['suite']==digest(WORK/'cases.rs') and record['plan']==digest(WORK/'PLAN.md'))
    require(record['parity'] == digest(HERE / 'parity.txt'))
    require(record['builds'][0] == BASE)
    decisions = {}
    values = {}
    for expected, sample in zip(schedule(), record['samples'], strict=True):
        repeat, i, k, line, cpu, wall = sample
        require(expected == (repeat, i, k) and cpu > 0 and wall > 0)
        check(positions[i], line)
        require(0 < line[0] <= LIMIT and line[1] > 0)
        require(line == decisions.setdefault(i, line))
        values[repeat, i, k] = (cpu, wall)

    def summary(column):
        pairs = [[sum(values[r, i, k][column] for r in range(4)) for k in range(2)]
                 for i in range(24)]
        totals = [sum(z) for z in zip(*pairs)]
        return dict(faster=sum(y < x for x, y in pairs),
                    median_ratio=median(y/x for x, y in pairs),
                    total_ratio=totals[1]/totals[0], total_ns=totals)
    cpu,wall=summary(0),summary(1)
    require(len(record['tests'])==77 and 'search::memo::memo_tests::score_is_reused_inside_one_search' in record['tests'])
    keep=cpu['faster']>=15 and max(cpu['total_ratio'],wall['total_ratio'])<=.98
    return dict(positions=len(decisions),keep=keep, requests=len(values), tests=len(record['tests']),
                nodes_per_build=4 * sum(v[0] for v in decisions.values()),
                process=cpu, elapsed=wall)


if __name__ == '__main__':
    if sys.argv[1:] == ['--audit']:
        print(json.dumps(validate(json.loads((WORK/'speed.json').read_text())), indent=2))
    else:
        data = run(*map(Path, sys.argv[1:]))
        validate(data)
        print(json.dumps(data, separators=(',', ':')))
