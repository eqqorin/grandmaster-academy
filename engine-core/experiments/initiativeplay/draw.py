"""Check the new draw for missed chances, from the first unforced white move."""
import sys,json,chess.engine
from pathlib import Path
from chance import here,configure,digest,analyze
ids=json.loads((here/'builds.json').read_text())
sf=Path(sys.argv[1])
assert digest(sf)==ids['reference']
path=here/'second-b.jsonl'
proof=json.loads(path.with_suffix('.json').read_text())['second-b']
assert digest(path)==proof['log_sha256'] and proof['draws']==1 and proof['zero_depth']==[0,0]
h,r,footer=map(json.loads,path.read_text().splitlines())
assert h['ms']==1000 and r['index']==159 and footer['complete']
g=next(g for g in r['games'] if not g['white'])
assert g['score']==.5 and g['termination']=='FIFTY_MOVES'
b=chess.Board()
for token in r['opening'].split():b.push_uci(token)
records=[]
with chess.engine.SimpleEngine.popen_uci(str(sf.resolve()),timeout=120) as e:
    assert configure(e,True)==r['reference']
    for i,token in enumerate(g['moves'].split()):
        if b.turn:
            move=b.parse_uci(token)
            best=analyze(e,b,50000)
            played=best if best['move']==token else analyze(e,b,50000,move)
            records.append((b.copy(),dict(turn=b.fullmove_number,fen=b.fen(),nodes=g['search'][i][0],best=best,
                                         played=played,gap=best['score']-played['score'])))
        b.push_uci(token)
    assert b.is_fifty_moves() and b.ply()==244 and len(records)==114
    # Check the three best positions and two largest apparent missed gains.
    for b,r in sorted(records,key=lambda t:-t[1]['best']['score'])[:3]+sorted(records,key=lambda t:-t[1]['gap'])[:2]:
        if 'deep_best' in r:continue
        best=analyze(e,b,1500000)
        played=analyze(e,b,1500000,b.parse_uci(r['played']['move']))
        r.update(deep_best=best,deep_played=played,deep_gap=best['score']-played['score'])
print(json.dumps([r for _,r in records],indent=2))
