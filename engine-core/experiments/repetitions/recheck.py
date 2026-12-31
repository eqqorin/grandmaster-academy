"""Force both choices wherever the search patch changed a recorded choice."""
from pathlib import Path
import json
import sys

import chess.engine

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent/'threats'))
from deepen import configure, digest, search


def audit(cases, reference):
    analysis = json.loads((HERE/'analysis.json').read_text())
    players = json.loads((HERE/'screen.json').read_text())['engines']
    histories = json.loads(cases.read_text())
    if digest(cases) != analysis['cases'] or digest(reference) != players[2] or len(histories) != 67:
        raise ValueError('Unexpected histories or opponent')
    moves = {}
    for row in analysis['history']:
        for i, old, new in row['changed']:
            if old == new or old != histories[i]['played']:
                raise ValueError('Unexpected comparison')
            moves.setdefault(i, {}).setdefault(old, []).append(row['nodes'])
            moves[i].setdefault(new, []).append(row['nodes'])
    results = []
    expected = json.loads((HERE.parent/'incursion/verified.json').read_text())['reference']
    with chess.engine.SimpleEngine.popen_uci(str(reference.resolve()), timeout=90) as engine:
        if configure(engine, True) != expected:
            raise ValueError('Reference settings')
        for i, alternatives in sorted(moves.items()):
            case = histories[i]
            board = chess.Board()
            for uci in case['sequence'].split():
                if board.is_game_over() or board.is_repetition(3):
                    raise ValueError('Past terminal move')
                board.push_uci(uci)
            if board.fen() != case['fen'] or board.ply() + 1 != case['ply']:
                raise ValueError('Wrong history')
            trial = board.copy()
            trial.push_uci(case['played'])
            if not trial.is_repetition(2) or trial.is_repetition(3):
                raise ValueError('Position count')
            row = dict(index=i, fen=case['fen'], options={})
            for uci in sorted(alternatives):
                san = board.san(board.parse_uci(uci))
                row['options'][uci] = search(engine, board, 600000, san)
            results.append(row)
    return dict(cases=analysis['cases'], reference=players[2], results=results)


if __name__ == '__main__':
    print(json.dumps(audit(*map(Path, sys.argv[1:])), indent=2))
