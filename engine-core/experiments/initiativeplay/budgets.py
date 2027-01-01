"""Check how much search the quiet-check variant needs to prefer Rd5."""
from pathlib import Path
import sys,json,chess.engine
from race import here,ids,load,digest,analyze,configure
path=Path(sys.argv[1])
assert digest(path)==ids['forcing']
b,_,_=load(80)
game=json.loads((here/'forcing-continue-1000.jsonl').read_text().splitlines()[0])['game']
assert game['white']==0
n=game['search'][0][0]
with chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120) as e:
    configure(e)
    rows=[analyze(e,b,k) for k in sorted({n,344576,*range(100000,1000001,50000)})]
    assert any(x['nodes']==n and x['move']==game['moves'].split()[0] for x in rows)
print(json.dumps(dict(continuation_nodes=n,trials=rows),indent=2))
