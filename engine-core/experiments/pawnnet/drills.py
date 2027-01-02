"""Check search budgets on the deterministic sample, hiding all solutions from UCI."""
from collections import Counter, defaultdict
from pathlib import Path
import sys
import json
import chess.syzygy

from spaced import HERE, diagram, digest, require, load
sys.path.insert(0, str(HERE.parent / 'levers'))
import quiz
from keys import group

# Reuse the existing UCI runner and sampling hash with the new geometry.
quiz.diagram = diagram


def result(path, tables):
    rows = quiz.sample(path)
    runs = load(path / 'answers.json')
    require(runs['source'] == digest(path / 'keys.json'))
    require(runs['engine'] == load(path / 'screen.json')['engines'][1])
    totals = {}
    with chess.syzygy.open_tablebase(str(tables)) as tb:
        for limit in quiz.LIMITS:
            outcomes = Counter()
            nodes = 0
            hits = set()
            detail = defaultdict(Counter)
            for i, (row, answer) in enumerate(zip(rows, runs['attempts'][str(limit)], strict=True)):
                move, count, depth = answer
                require(0 < count <= limit and depth > 0)
                nodes += count
                b, key, target = diagram(row)
                chosen = b.parse_uci(move)
                b.push(chosen)
                actual = -tb.probe_wdl(b)
                require(actual in (-2, 0, 2) and actual <= target)
                require((actual == target) == (key == chosen))
                if key == chosen:
                    hits.add(i)
                    name = 'solved'
                else:
                    name = 'lost_draw' if target == 0 else ('drew_win' if actual == 0 else 'lost_win')
                outcomes[name] += 1
                detail[group(row)][name] += 1
            totals[limit] = dict(sample=len(rows), nodes=nodes, outcomes=outcomes, detail=detail)
            if limit == quiz.LIMITS[0]:
                first = hits
    return dict(budgets=totals, recovered=sorted(hits - first), regressed=sorted(first - hits),
                still_wrong=sorted(set(range(len(rows))) - hits - first))


if __name__ == '__main__':
    if sys.argv[1] == '--audit':
        data = result(HERE, Path(sys.argv[2]))
    else:
        data = quiz.run(HERE, Path(sys.argv[1]))
    print(json.dumps(data, separators=(',', ':')))
