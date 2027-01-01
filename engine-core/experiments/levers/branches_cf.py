"""Reconstruct the seven archived choices from the unmodified game histories."""
from pathlib import Path
import json
import sys
import chess.engine

HERE = Path(__file__).resolve().parent
OLD = HERE.parent/'dispatch'
sys.path.insert(0, str(OLD))
from large import cases, require, load, digest, check, search, configure

BUDGETS = (150000, 600000, 2400000)
PARENT = load(OLD/'defending-bench.json')['engine']


def positions():
    for (b, r, _), v in zip(cases(), load(OLD/'large.json')['rows'], strict=True):
        require(r['game'] == v['game'])
        moves = sorted(set(r['scores']) | {line['choice'] for line in v['lines']})
        require({v['free']['choice'], r['played']} <= set(moves))
        yield b, dict(game=v['game'], fen=b.fen(), moves=moves,
                      reference=v['free']['choice'], actual=r['played'])


def child(b, move):
    after = b.copy()
    after.push_san(move)
    return after


def run(exe):
    sha = digest(exe)
    out = []
    with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()), timeout=180) as cf:
        configure(cf)
        def probe(b):
            return [search(cf,b,n) for n in BUDGETS]

        for b, item in positions():
            branches = {m:probe(child(b,m)) for m in item['moves']} if sha == PARENT else {}
            out.append(dict(**item, root=probe(b), children=branches))
    return dict(engine=sha, source=digest(OLD/'large.json'), rows=out)


def audit(data):
    require(data['source'] == digest(OLD/'large.json') and len(data['rows']) == 7)
    def verify(b, rows):
        for row, n in zip(rows, BUDGETS, strict=True):
            check(b,row,n)
            require(row['used'] <= n)
    summary = []
    for (b, item), record in zip(positions(), data['rows'], strict=True):
        require(all(record[k] == val for k,val in item.items()))
        verify(b,record['root'])
        choices = record['children']
        require(sorted(choices) == (item['moves'] if data['engine']==PARENT else []))
        for move, rows in choices.items():
            verify(child(b,move), rows)
        summary.append(dict(game=item['game'], reference=item['reference'],
                            choices=[r['choice'] for r in record['root']],
                            forced={m:[-x['score'] for x in lines] for m,lines in choices.items()}))
    return summary


if __name__ == '__main__':
    data = run(Path(sys.argv[1]))
    audit(data)
    print(json.dumps(data,indent=2))
