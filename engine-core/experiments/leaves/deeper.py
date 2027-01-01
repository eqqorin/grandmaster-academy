"""Repeat all seven large, same-direction disagreements with larger node budgets."""
import json
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import sys
import chess.engine
from inputs import HERE, require, digest, load
from splits import audit, positions
from delay import check, search, configure

LIMITS = (24000, 150000, 600000, 2400000)


def cases():
    report = audit(load(HERE/'splits.json'))
    require(report == load(HERE/'differences.json'))
    for (board, row), change in zip(positions(), report['changes'], strict=True):
        d = change['delta_cp']
        if min(d) >= 30 or max(d) <= -30:
            yield board, row


def run(paths):
    sha = [digest(p) for p in paths]
    require(sha == load(HERE/'matches.json')['leaves-parent']['hashes'])
    def job(task):
        board, row, path = task
        with chess.engine.SimpleEngine.popen_uci(str(path.resolve()), timeout=180) as engine:
            configure(engine)
            return dict(offset=row['offset'], lines=[search(engine, board, n) for n in LIMITS])
    with ThreadPoolExecutor(max_workers=3) as pool:
        rows = list(pool.map(job, [(b.copy(), r, p) for b, r in cases() for p in paths]))
    return dict(matches=digest(HERE/'matches.json'), splits=digest(HERE/'splits.json'), hashes=sha, rows=rows)


def verify(report):
    require(report['matches'] == digest(HERE/'matches.json') and report['splits'] == digest(HERE/'splits.json'))
    require(report['hashes'] == load(HERE/'matches.json')['leaves-parent']['hashes'])
    result = []
    rows = iter(report['rows'])
    for board, position in cases():
        out = dict(offset=position['offset'])
        for name in ('trial', 'parent'):
            data = next(rows)
            require(data['offset'] == position['offset'])
            for line, n in zip(data['lines'], LIMITS, strict=True):
                check(board, line, n)
            out[name] = [line['choice'] for line in data['lines']]
            require(out[name][0] == position[name])
        result.append(out)
    require(next(rows, None) is None)
    return dict(budgets=LIMITS, results=result)


if __name__ == '__main__':
    if sys.argv[1] == '--audit':
        print(json.dumps(verify(load(HERE/'deeper.json')), indent=2))
    else:
        data = run(list(map(Path, sys.argv[1:])))
        verify(data)
        print(json.dumps(data, indent=2))
