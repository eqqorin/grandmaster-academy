"""Fixed budgets on the original line and deeper reference checks for changed moves."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine
from games import HERE, STOCKFISH, digest, history, samples
from sample import applies, discoveries
from audit import analyze, configure, signature


def training():
    source = json.loads((HERE.parent / 'development/original.json').read_text())
    row = next(r for r in source['records'] if r['index'] == 1 and r['plies'] == 22)
    b = history(row, 'history')
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve())))
                   for p in (prior, trial)]
        trials = []
        for budget in (10_000, 20_000, 50_000, row['budget'], 100_000, 200_000, 500_000):
            entry = dict(budget=budget)
            for key, engine in zip(('prior', 'trial'), engines):
                m, cp, nodes, depth, pv = signature(engine, b, budget)
                entry[key] = dict(san=b.san(m), move=m.uci(), depth=depth, nodes=nodes,
                                  cp=cp.relative.score(mate_score=5000), line=b.variation_san(pv))
            trials.append(entry)
    return dict(fen=b.fen(), moves=row['history'], trials=trials,
                discoveries=[b.san(m) for m in discoveries(b)])


def recheck(job):
    label, row = job
    b = history(row, 'moves')
    if label == 'training':
        moves = {x[side]['move'] for x in row['trials'] for side in ('prior', 'trial')}
    else:
        moves = {row[side]['move'] for side in ('prior', 'trial')}
    scores = {}
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()), timeout=120) as engine:
        configure(engine, True)
        for move in sorted(moves):
            m = b.parse_uci(move)
            cp, pv = analyze(engine, b, 1_000_000, m)
            scores[move] = dict(san=b.san(m), cp=cp, line=b.variation_san(pv[:12]))
    change = None if label == 'training' else scores[row['trial']['move']]['cp'] - scores[row['prior']['move']]['cp']
    print(label, change, file=sys.stderr, flush=True)
    return dict(source=label, fen=b.fen(), scores=scores, delta=change)


if __name__ == '__main__':
    prior, trial, ref = map(Path, sys.argv[1:4])
    hashes = list(map(digest, (prior, trial, ref)))
    if hashes[2] != STOCKFISH:
        raise ValueError('Expected original binaries')
    example = training()
    jobs = [('training', example)]
    seen = set()
    for i, row in enumerate(samples(hashes)):
        key = ' '.join(row['fen'].split()[:4])
        if key in seen or row['fen'] == example['fen']:
            raise ValueError('Repeated position')
        seen.add(key)
        if not applies(history(row, 'moves')) and (row['changed'] or i >= 64):
            raise ValueError('Unexpected change or ineligible fresh position')
        if row['prior']['move'] != row['trial']['move']:
            jobs.append((i, row))
    with ThreadPoolExecutor(3) as pool:
        probes = list(pool.map(recheck, jobs))
    print(json.dumps(dict(sha256=hashes, nodes=1_000_000, example=example, probes=probes), indent=2))
