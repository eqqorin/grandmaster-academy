"""Re-search the previous forecast with less and less of the attack left to find."""
import json,sys,re
from pathlib import Path
import chess.engine
from chance import here,analyze,configure,digest
last=here.parent/'kingnet'
def data(p):return json.loads(p.read_text())
reg=data(last/'regression.json')
line=re.sub(r'\d+\.(?:\.\.)?', '',reg['chosen']['line']).split()
moves=json.loads((last/'start.jsonl').read_text().splitlines()[1])['game']['moves'].split()
b=chess.Board()
for m in moves[:29]:
    b.push_uci(m)
assert b.fen()==reg['position']
positions={'before':b.copy()}
for i,san in enumerate(line,1):
    m=b.parse_san(san)
    if i<12:
        assert m.uci()==moves[28+i]
    else:
        actual=b.copy()
        actual.push_uci(moves[40])
        positions['Re1']=actual
    b.push(m)
    if i%2==0:positions[san]=b.copy()
assert len(positions)==8 and b.fen()==data(last/'forecast.json')['fen']
out={}
ids=data(here/'builds.json')
ids['net']=data(last/'builds.json')['net']
for model,exe in zip(['direct','net','activity','forcing'],sys.argv[1:],strict=True):
    assert digest(Path(exe))==ids[model]
    rows=[]
    with chess.engine.SimpleEngine.popen_uci(str(Path(exe).resolve()),timeout=120) as e:
        configure(e)
        for name,b in positions.items():
            assert b.turn==chess.BLACK
            row=dict(after=name,fen=b.fen(),trials=[analyze(e,b,n) for n in (12000,60000,300000)])
            if name=='before':
                row['trials'].append(analyze(e,b,644160))
                if model!='direct':
                    ref=reg if model=='net' else data(here/(model+'-root.json'))
                    assert row['trials'][-1]==ref['chosen']
            rows.append(row)
    out[model]=rows
print(json.dumps(out,indent=2))
