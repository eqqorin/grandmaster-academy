"""Evaluate each changed first move at depth seven with equal offline reference work."""
import json
from pathlib import Path
import sys

import chess.engine
from focus import HERE, configure, digest, search
from depth import positions


def check(reference):
    table = HERE/'depth.json'
    cases = []
    if digest(reference) not in (HERE/'PLAN.md').read_text():
        raise ValueError('Wrong reference build')
    with chess.engine.SimpleEngine.popen_uci(str(reference.resolve()),timeout=90) as player:
        settings = configure(player, True)
        if settings!=json.loads((HERE.parent/'races/verified.json').read_text())['reference']:
            raise ValueError('Wrong settings')
        data = json.loads(table.read_text())
        for i,(board,item) in enumerate(zip(positions(),data['rows'],strict=True)):
            if board.fen()!=item['fen']:
                raise ValueError('History mismatch')
            moves = [board.san(board.parse_uci(k['pv'][0])) for k in item['pair']]
            if moves[0]!=moves[1]:
                tests = [search(player,board,800000,m) for m in moves]
                cases.append(dict(index=i,fen=item['fen'],moves=moves,tests=tests,
                                  diff=tests[1]['score']-tests[0]['score']))
    if len(cases)!=data['changed']:
        raise ValueError('Missing case')
    return dict(reference=digest(reference),source=digest(table),cases=cases)


if __name__=='__main__':
    print(json.dumps(check(Path(sys.argv[1])),indent=2))
