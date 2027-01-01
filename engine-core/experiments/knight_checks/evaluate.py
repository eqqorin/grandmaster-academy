"""Compare independently identified opportunities and both evaluator settings."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine
from roots import HERE, CORE, board, eligible, candidates

sys.path.insert(0, str(HERE.parent / 'king_defense'))
from assess import configure, grade, STOCKFISH, result, digest, compare
import duel


def screen(engines):
    positions = json.loads((HERE / 'positions.json').read_text())
    records = []
    for i, row in enumerate(positions):
        b = board(row)
        prior, trial = [result(e,b,10000) for e in engines[:2]]
        r = dict(index=i, default=prior, trial=trial)
        if prior['move'] != trial['move']:
            r['reference'] = grade(engines[2], b, r, 300000)
            print(i, prior['san'], trial['san'], r['reference']['delta'], flush=True)
        records.append(r)
    for r in records:
        if 'reference' in r:
            b = board(positions[r['index']])
            r['deeper'] = grade(engines[2], b, r, 1000000)
            print('deep', r['index'], r['deeper']['delta'], flush=True)
    return dict(nodes=10000, reference_nodes=300000, recheck_nodes=1000000, records=records)


def tactic(engines):
    assets = json.loads((CORE.parent / 'assets/problems.json').read_text())
    row = next(r for r in assets if r[0] == '02nDq')
    b = chess.Board(row[1])
    choices = sorted(m.uci() for m in candidates(b))
    if choices != [row[2][0]]:
        raise ValueError('Unexpected discovery set')
    sweep, depths = [], []
    for n in (1000,2000,3000,5000,7500,10000,15000,20000,30000,50000,100000,200000,500000):
        a, c = [result(e,b,n) for e in engines[:2]]
        sweep.append(dict(nodes=n, default=a, trial=c))
        print(n, a['san'], c['san'], a['depth'], c['depth'], flush=True)
    for d in range(1,8):
        responses = {}
        for label, engine in zip(('default','trial'), engines[:2], strict=True):
            r = engine.analyse(b, chess.engine.Limit(depth=d,nodes=500000), game=object())
            if r['depth'] != d:
                raise ValueError('Incomplete search')
            responses[label] = dict(san=b.san(r['pv'][0]), nodes=r['nodes'],
                                    score=r['score'].relative.score(mate_score=5000),
                                    line=b.variation_san(r['pv']))
        depths.append(dict(depth=d, **responses))
    return dict(puzzle=row[0], fen=row[1], target=row[2][0], sweep=sweep, iterations=depths)


def run(mode, paths):
    hashes = list(map(digest, paths))
    if hashes[-1] != STOCKFISH or len(set(hashes)) != 3:
        raise ValueError('Unexpected engines')
    if mode == 'repeat':
        return duel.run(*paths, repeat=True, folder=HERE)
    if mode in ('puzzles', 'combined_puzzles'):
        data = compare(paths[:2], 10000, selector=eligible, subset='discovered')
        if (data['discovered']['count'] + data['other']['count'] != 1279
                or data['other']['signatures_changed']):
            raise ValueError('Isolation or sample failed')
        print(data)
    elif mode in ('independent', 'target', 'combined'):
        with ExitStack() as stack:
            engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p), timeout=120))
                       for p in paths]
            for e in engines[:2]:
                configure(e)
            settings = configure(engines[2], True)
            report = screen(engines) if mode == 'independent' else tactic(engines)
            data = dict(sha256=hashes, settings=settings, **report)
    else:
        raise ValueError('Unknown test')
    (HERE / (mode + '.json')).write_text(json.dumps(data,indent=2) + '\n')


if __name__ == '__main__':
    run(sys.argv[1], [Path(p).resolve() for p in sys.argv[2:]])
