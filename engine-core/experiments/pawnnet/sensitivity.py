"""Post hoc sensitivity check of every held-out move difference of at least a pawn."""
from pathlib import Path
import json
import sys
import chess.engine

from holdout import audit, sample, HERE, load, require, digest, search, check, configure

NODES = 1200000


def selected(work):
    data = load(HERE / 'moves.json')
    baseline = audit(work, data)
    require(baseline == load(HERE / 'move-results.json'))
    for i, (board, key) in enumerate(sample(work)):
        delta = baseline['deltas_cp'][i]
        if abs(delta) >= 100:
            r = data['rows'][i]
            yield board, dict(index=i, key=key, shallow=delta,
                              moves=[x['choice'] for x in r['choices']])


def measure(work, ref):
    require(digest(ref) == load(HERE / 'verified.json')['sha256'])
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()), timeout=120) as sf:
        require(configure(sf, True) == load(HERE / 'verified.json')['reference'])
        for b, r in selected(work):
            lines = [search(sf, b, NODES, m) for m in r['moves']]
            yield dict(**r, lines=lines, deep=lines[1]['score']-lines[0]['score'])


def validate(work, evidence):
    summary = []
    for (board, spec), row in zip(selected(work), evidence, strict=True):
        require(all(row[k] == v for k, v in spec.items()))
        for choice, line in zip(spec['moves'], row['lines'], strict=True):
            check(board, line, NODES)
            require(choice == line['choice'])
        require(row['deep'] == row['lines'][1]['score'] - row['lines'][0]['score'])
        summary.append([row[k] for k in ('index', 'moves', 'shallow', 'deep')])
    return summary


if __name__ == '__main__':
    work = Path(sys.argv[1])
    if sys.argv[2] == '--audit':
        result = validate(work, load(HERE / 'sensitivity.json'))
    else:
        result = list(measure(work, Path(sys.argv[2])))
        validate(work, result)
    print(json.dumps(result, indent=2))
