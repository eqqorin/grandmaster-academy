"""Score each previously unmeasured retry choice at the same two fixed node budgets."""
import json
from pathlib import Path
import sys
import chess.engine
from inputs import HERE, digest, load, require
from delay import configure, check, search
from splits import BUDGETS
from deeper import cases, verify


def additions():
    retry = verify(load(HERE/'deeper.json'))['results']
    for (board, item), row in zip(cases(), retry, strict=True):
        require(row['offset'] == item['offset'])
        extra = set(row['trial'] + row['parent']) - {item['trial'], item['parent']}
        for move in sorted(extra):
            yield board, item['offset'], move


def run(ref):
    identity = load(HERE/'verified.json')
    require(digest(ref) == identity['sha256'])
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()), timeout=180) as engine:
        require(configure(engine, True) == identity['reference'])
        return dict(binary=digest(ref), retry=digest(HERE/'deeper.json'),
                    rows=[dict(offset=i, move=m, lines=[search(engine,b,n,m) for n in BUDGETS])
                          for b, i, m in additions()])


def audit(result):
    require(result['binary'] == load(HERE/'verified.json')['sha256'])
    require(result['retry'] == digest(HERE/'deeper.json'))
    for (b, i, m), row in zip(additions(), result['rows'], strict=True):
        require(row['offset'] == i and row['move'] == m)
        for line, n in zip(row['lines'], BUDGETS, strict=True):
            check(b, line, n)
            require(line['choice'] == m)


if __name__ == '__main__':
    result = load(HERE/'extra.json') if sys.argv[1] == '--audit' else run(Path(sys.argv[1]))
    audit(result)
    print(json.dumps(result, indent=2))
