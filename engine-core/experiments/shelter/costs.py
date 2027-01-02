"""Check both answers on every benchmark whose first-move correctness changed."""
from pathlib import Path
import json
import sys
import chess
import chess.engine

from review import configure, digest, search, source

root = Path(__file__).resolve().parent


def compare(reference):
    meta = json.loads((source/'matches.json').read_text())['approach-external']
    if digest(reference)!=meta['hashes'][1]:
        raise ValueError("Unexpected reference")
    changes = {}
    for nodes in (10000,20000):
        data = json.loads((root/f'retest-{nodes}.json').read_text())
        for case in data['changes']:
            fields = (case['id'],case['fen'],case['answer'],*case['chosen'])
            changes.setdefault(fields,[]).append(nodes)
    cases = []
    with chess.engine.SimpleEngine.popen_uci(str(reference.resolve()),timeout=90) as engine:
        if configure(engine,True)!=meta['reference']:
            raise ValueError("Settings")
        for (key,fen,answer,a,b),budgets in sorted(changes.items()):
            board = chess.Board(fen)
            left,right = [search(engine,board,240000,opt) for opt in (a,b)]
            cases.append(dict(id=key,fen=fen,answer=answer,budgets=budgets,control=left,trial=right,
                              gap=right['score']-left['score']))
    return dict(reference=digest(reference),cases=cases)


if __name__=='__main__':
    print(json.dumps(compare(Path(sys.argv[1])),indent=2))
