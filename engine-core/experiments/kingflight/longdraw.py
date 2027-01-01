"""Test the last 142 half-moves against independent tables. Screen earlier Black decisions."""
from start import configure,here,Path,sys,digest,chess,json
import chess.syzygy
sys.path.insert(0,str(here.parent/'initiative'))
from review import analyze
sf_path,tb=map(Path,sys.argv[1:3])
ids=json.loads((here/'builds.json').read_text())
h,r,_,_=map(json.loads,(here/'king-fast-3.jsonl').read_text().splitlines())
assert h['engine_sha256']==[ids['king'],ids['reference']] and digest(sf_path)==ids['reference']
assert r['index']==62 and h['ms']==200
g=next(g for g in r['games'] if g['white']==1)
assert g['score']==.5 and g['termination']=='INSUFFICIENT_MATERIAL'
b=chess.Board()
for m in r['opening'].split():b.push_uci(m)
checks=[]
positions=[]
with chess.syzygy.open_tablebase(str(tb)) as tables:
    for i,t in enumerate(g['moves'].split()):
        m=b.parse_uci(t)
        if len(b.piece_map())<=5:
            w,z=tables.probe_wdl(b),tables.probe_dtz(b)
            assert w==z==0
            checks.append(dict(ply=b.ply(),fen=b.fen(),move=b.san(m),wdl=w,dtz=z))
        elif not b.turn:
            positions.append((b.copy(),m,g['search'][i]))
        b.push(m)
assert b.ply()==323 and b.is_insufficient_material() and len(checks)==142
assert len(positions)==82
if sys.argv[3]=='proof':
    tables={p.name:digest(p) for p in sorted(tb.glob('*.rtb?'))}
    print(json.dumps(dict(tables=tables,checks=checks),indent=2))
else:
    rows=[]
    with chess.engine.SimpleEngine.popen_uci(str(sf_path.resolve()),timeout=180) as e:
        assert configure(e,True)==r['reference']
        for b,m,(n,d) in positions:
            value=analyze(e,b,48000)
            rows.append(value['score'])
            print(json.dumps(dict(turn=b.fullmove_number,fen=b.fen(),move=b.san(m),budget=n,depth=d,reference=value)),flush=True)
        best=max(range(len(rows)),key=rows.__getitem__)
        b,m,_=positions[best]
        deep=analyze(e,b,900000)
        answer=deep if deep['move']==m.uci() else analyze(e,b,900000,m)
        print(json.dumps(dict(recheck=b.fullmove_number,played=answer,alternative=deep)))
