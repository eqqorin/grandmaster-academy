"""Group unchanged puzzle labels by first move and existing theme."""
from start import here, digest, require
import json,chess
from collections import defaultdict
bank=here.parents[2]/'assets/problems.json'
us,sf=[json.loads((here/(tag+'-bank.json')).read_text()) for tag in ('direct','reference')]
require(us['bank']==sf['bank']==digest(bank))
a,b=set(us['hits']),set(sf['hits'])
out=defaultdict(lambda:dict(total=0,crown=0,reference=0,missed_both=0,missed_only_by_crown=[]))
cases={r[1]:r for r in json.loads(bank.read_text()) if r[4]!='mateIn1'}
require(len(cases)==1279)
for key,fen,solution,rating,tag in cases.values():
    board=chess.Board(fen)
    move=board.parse_uci(solution[0])
    group='check' if board.gives_check(move) else 'capture' if board.is_capture(move) else 'promotion' if move.promotion else 'quiet'
    for name in ['all','first/'+group,'theme/'+tag]:
        d=out[name]
        d['total']+=1
        d['crown']+=key in a
        d['reference']+=key in b
        d['missed_both']+=key not in a|b
        if key in b-a:d['missed_only_by_crown'].append(key)
print(json.dumps(out,indent=2,sort_keys=True))
