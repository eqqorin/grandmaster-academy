"""Look for the largest lost chance after the chosen Ra4, measuring every white turn."""
import sys,json,chess.engine
from pathlib import Path
from chance import here,digest,analyze,configure
ids=json.loads((here/'builds.json').read_text())
sf=Path(sys.argv[1])
assert digest(sf)==ids['reference']
log=here/'forcing-continue-500.jsonl'
proof=json.loads((here/'diagnostic.json').read_text())['forcing-continue-500']
assert digest(log)==proof['log_sha256']
row=json.loads(log.read_text().splitlines()[0])
g=row['game']
assert g['white']==0 and g['score']==.5
b=chess.Board()
for token in proof['history'].split():b.push_uci(token)
assert b.fen()==row['start']
records=[]
with chess.engine.SimpleEngine.popen_uci(str(sf.resolve()),timeout=120) as e:
    assert configure(e,True)==row['reference']
    for i,token in enumerate(g['moves'].split()):
        if b.turn==chess.WHITE:
            move=b.parse_uci(token)
            best=analyze(e,b,100000)
            played=best if best['move']==token else analyze(e,b,100000,move)
            records.append((b.copy(),dict(turn=b.fullmove_number,fen=b.fen(),nodes=g['search'][i][0],best=best,
                                           played=played,gap=best['score']-played['score'])))
        b.push_uci(token)
    assert b.is_insufficient_material()
    for b,r in sorted(records,key=lambda t:-t[1]['gap'])[:3]:
        best=analyze(e,b,1500000)
        played=analyze(e,b,1500000,b.parse_uci(r['played']['move']))
        r.update(deep_best=best,deep_played=played,deep_gap=best['score']-played['score'])
print(json.dumps([r for _,r in records],indent=2))
