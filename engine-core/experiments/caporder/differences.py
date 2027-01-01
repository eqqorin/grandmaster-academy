"""Study the first different move in every internal color pair, including all ties."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from statistics import median
import json
import sys
import chess.engine
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'invasion'))
from common import require, digest, load
from delay import search, configure, check

TAG = 'caporder-parent'
BUDGETS = (60000, 240000)
PATH = HERE / (TAG+'.jsonl')


def positions():
    require(digest(PATH) == load(HERE/'matches.json')[TAG]['log_sha256'])
    header, *pairs, finish = map(json.loads, PATH.read_text().splitlines())
    require(finish['complete'] and len(pairs) == 16 and header['nodes'] == 24000)
    for i, row in enumerate(pairs, 48):
        require(row['index'] == i)
        left, right = row['games']
        require({left['white'], right['white']} == {0, 1})
        a, b = left['moves'].split(), right['moves'].split()
        if a == b:
            require(left['termination'] == right['termination'] and left['score'] + right['score'] == 1)
            continue
        board = chess.Board()
        for token in row['opening'].split():
            board.push_uci(token)
        require(board.ply() == 16)
        for j, (u, v) in enumerate(zip(a, b)):
            if u != v:
                t, p = (u, v) if j % 2 == left['white'] else (v, u)
                yield board, dict(offset=i, ply=17+j, fen=board.fen(),pieces=len(board.piece_map()),
                    trial=board.san(board.parse_uci(t)), parent=board.san(board.parse_uci(p)),
                    points=left['score']+right['score'])
                break
            board.push_uci(u)
        else:
            raise ValueError('unequal games with identical prefixes')


def run(ref):
    verified = load(HERE/'verified.json')
    require(digest(ref) == verified['sha256'])
    def score(job):
        board, item = job
        with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()), timeout=180) as engine:
            require(configure(engine, True) == verified['reference'])
            free = search(engine, board, BUDGETS[-1])
            forced = [[search(engine, board, n, item[k]) for k in ('trial','parent')] for n in BUDGETS]
            return dict(position=item, free=free, forced=forced)
    with ThreadPoolExecutor(max_workers=3) as pool:
        rows = list(pool.map(score, positions()))
    return dict(log=digest(PATH), reference=digest(ref), rows=rows)


def audit(report):
    require(report['log'] == digest(PATH) and report['reference'] == load(HERE/'verified.json')['sha256'])
    changes, preferred = [], [0, 0]
    for (board, item), entry in zip(positions(), report['rows'], strict=True):
        require(item == entry['position'])
        check(board, entry['free'], BUDGETS[-1])
        for i, k in enumerate(('trial','parent')):
            preferred[i] += item[k] == entry['free']['choice']
        deltas = []
        for n, lines in zip(BUDGETS, entry['forced'], strict=True):
            for k, line in zip(('trial','parent'), lines, strict=True):
                check(board, line, n)
                require(item[k] == line['choice'])
            deltas.append(lines[0]['score'] - lines[1]['score'])
        changes.append(dict(offset=item['offset'], ply=item['ply'], pieces=item['pieces'], trial=item['trial'],
                            parent=item['parent'], delta_cp=deltas))
    stats = []
    for i, budget in enumerate(BUDGETS):
        values = [row['delta_cp'][i] for row in changes]
        stats.append(dict(nodes=budget, positive=sum(d > 0 for d in values),
                          negative=sum(d < 0 for d in values), tied=values.count(0),
                          median=median(values) if values else None))
    return dict(diverged=len(changes), identical=16-len(changes), free_agreement=preferred,
                improved_both_30cp=sum(min(row['delta_cp']) >= 30 for row in changes),
                worsened_both_30cp=sum(max(row['delta_cp']) <= -30 for row in changes),
                forced=stats, changes=changes)


if __name__ == '__main__':
    if sys.argv[1] == '--audit':
        print(json.dumps(audit(load(HERE/'deltas.json')), indent=2))
    else:
        result = run(Path(sys.argv[1]))
        audit(result)
        print(json.dumps(result, indent=2))
