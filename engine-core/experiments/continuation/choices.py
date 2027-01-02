"""Review every change in puzzle agreement. No new games or training."""
from pathlib import Path
import json
import sys

import chess
import chess.engine

from diagnostic import ROOT, EARLIER, configure, digest, search


def analyze(source, reference):
    audit = json.loads((EARLIER/'verified.json').read_text())
    if digest(reference) != audit['sha256']:
        raise ValueError('Expected the original local reference')
    pool = {}
    hashes = {}
    for budget in (10000, 20000):
        path = source / f'test-{budget}.json'
        data = json.loads(path.read_text())
        if (data['checks'] != 1279 or data['nodes'] != budget
                or digest(ROOT.parents[2]/'assets/problems.json') != data['puzzles']):
            raise ValueError('Wrong suite')
        hashes[path.name] = digest(path)
        for r in data['changes']:
            item = pool.setdefault(r['id'], dict(fen=r['fen'], answer=r['answer'], choices={}))
            if r['fen'] != item['fen'] or r['answer'] != item['answer'] or budget in item['choices']:
                raise ValueError('Changed or repeated diagrams')
            if len(set(r['chosen'])) != 2 or r['answer'] not in r['chosen']:
                raise ValueError('Inconsistent changed answers')
            item['choices'][budget] = r['chosen']
    with chess.engine.SimpleEngine.popen_uci(str(reference.resolve()), timeout=90) as engine:
        if configure(engine, True) != audit['reference']:
            raise ValueError('Unexpected settings')
        for key, item in pool.items():
            board = chess.Board(item['fen'])
            names = dict.fromkeys(m for pair in item['choices'].values() for m in pair)
            scores = {m:search(engine, board, 900000, m) for m in names}
            item['forced'] = scores
            item['delta'] = {n:scores[b]['score']-scores[a]['score'] for n,(a,b) in item['choices'].items()}
            print(key, item['delta'], file=sys.stderr, flush=True)
    return dict(reference=digest(reference), settings=audit['reference'], inputs=hashes, positions=pool)


if __name__ == '__main__':
    print(json.dumps(analyze(*map(Path,sys.argv[1:])), indent=2))
