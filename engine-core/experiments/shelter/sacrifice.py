"""Test whether an offline candidate preserves the repeated queen sacrifice."""
import argparse
import json
from pathlib import Path

import chess
import chess.engine
from review import configure, digest, search

ROOT = Path(__file__).resolve().parent


def test(player):
    def record(n):
        rows = json.loads((ROOT/f'retest-{n}.json').read_text())['changes']
        case, = [row for row in rows if row['id']=='06O8q']
        return case
    case = record(10000)
    if case != record(20000) or case['answer'] != 'Qxg6+' or case['chosen'][0]!=case['answer']:
        raise ValueError('Changed reference puzzle')
    board = chess.Board(case['fen'])
    budgets = [10000 << i for i in range(8)]
    with chess.engine.SimpleEngine.popen_uci(str(player.resolve()),timeout=90) as engine:
        configure(engine)
        lines = [search(engine,board,n) for n in budgets]
    return dict(engine=digest(player),id=case['id'],answer=case['answer'],attempts=lines,
                passed=all(line['choice']==case['answer'] for line in lines[:2]))


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('engine',type=Path)
    parser.add_argument('--record',action='store_true',help='save a known failure without a nonzero exit')
    args = parser.parse_args()
    result = test(args.engine)
    print(json.dumps(result,indent=2))
    if not result['passed'] and not args.record:
        raise SystemExit(1)
