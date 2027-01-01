"""Check the website's five paired smoke openings independently."""
import chess
import json
from pathlib import Path
from collections import Counter
import sys

base=Path(__file__).resolve().parent
lines=(base/'smoke.log').read_text().splitlines()
openings=Path(sys.argv[1]).read_text().strip().splitlines()
assert len(openings)==5 and len(lines)==11
results=Counter()
for i,record in enumerate(map(json.loads,lines[:-1])):
    expected='candidate' if (i%2)^((i//2)%2) else 'baseline'
    assert record['white']==expected and openings[i//2]==record['opening']
    board=chess.Board()
    for move in record['opening'].split()+record['moves']:
        assert not board.is_game_over() and not board.is_fifty_moves() and not board.is_repetition(3)
        board.push_uci(move)
    assert record['plies']==board.ply()
    if board.is_checkmate():
        result=int((board.turn==chess.BLACK)==(expected=='candidate'))
        reason='mate'
    elif board.is_game_over() or board.is_fifty_moves() or board.is_repetition(3):
        result=0.5
        reason='draw'
    else:
        assert board.ply()==312
        result=0.5
        reason='ply cap'
    assert result==record['score'] and reason==record['termination']
    results[result]+=1
points=results[1]+0.5*results[0.5]
assert lines[-1]==f'Candidate {points:g} / 10 SMOKE ONLY'
print(dict(wins=results[1],draws=results[0.5],losses=results[0],points=points))
