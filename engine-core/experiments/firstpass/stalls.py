"""Rescore all changed emergency choices on historical stalls, independent of selection."""
from pathlib import Path
import json
import sys
import chess.engine
from expired import HERE, OLD, cases, require, digest
from decisions import configure, search, check, load

LIMIT = 600000


def changes():
    frozen = load(HERE/'expired.json')
    require(frozen['prior'] == digest(OLD/'all-external.json'))
    for (b, event), r in zip(cases(), frozen['rows'], strict=True):
        require(r['fen'] == b.fen() and r['ply'] == event['ply'] and event['played'] == r['played'])
        if r['parent'] != r['trial']:
            yield b, r


def test(ref):
    require(digest(ref) == load(OLD/'verified.json')['sha256'])
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()), timeout=180) as engine:
        require(configure(engine, True) == load(OLD/'verified.json')['reference'])
        for b, r in changes():
            yield dict(game=r['game'], ply=r['ply'], free=search(engine, b, LIMIT),
                       forced=[search(engine, b, LIMIT, r[k]) for k in ('parent','trial')])


def audit(records):
    for (b, r), item in zip(changes(), records, strict=True):
        require([item['game'], item['ply']] == [r['game'], r['ply']])
        check(b, item['free'], LIMIT)
        for k, s in zip(('parent','trial'), item['forced'], strict=True):
            require(s['choice'] == r[k])
            check(b, s, LIMIT)


if __name__ == '__main__':
    data = load(HERE/'stalls.json') if sys.argv[1] == '--audit' else list(test(Path(sys.argv[1])))
    audit(data)
    print(json.dumps(data, indent=2))
