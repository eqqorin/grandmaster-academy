"""Test consecutive decisions from a historical opportunity, with no match credit."""
from pathlib import Path
import sys,json,chess.engine
from chance import here,position,digest,configure,analyze
source=here/'forcing-continue-500.jsonl'
proof=json.loads((here/'diagnostic.json').read_text())['forcing-continue-500']
assert digest(source)==proof['log_sha256']
g=json.loads(source.read_text().splitlines()[0])['game']
root,_=position(Path(sys.argv[1]))
next_board=root.copy()
for token in g['moves'].split()[:2]:next_board.push_uci(token)
assert g['white']==0 and g['moves'].split()[:2]==['b4a4','a3b5']
ref=json.loads((here/'convert.json').read_text())[1]
assert next_board.fen()==ref['fen'] and ref['deep_best']['move']=='c3b2'
ids=json.loads((here/'builds.json').read_text())
ids['net']=json.loads((here.parent/'kingnet/builds.json').read_text())['net']
out={}
for model,path in zip(['direct','net','activity','forcing'],map(Path,sys.argv[2:]),strict=True):
    assert digest(path)==ids[model]
    rows=[]
    with chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120) as e:
        configure(e)
        for name,nodes in [('original',[g['search'][i][0] for i in (0,2)]),('300k',[300000]*2),('1200k',[1200000]*2)]:
            first=analyze(e,root,nodes[0])
            second=analyze(e,next_board,nodes[1])
            rows.append(dict(budget=name,nodes=nodes,first=first,second=second,
                             both=first['move']=='b4a4' and second['move']=='c3b2'))
    out[model]=rows
print(json.dumps(out,indent=2))
