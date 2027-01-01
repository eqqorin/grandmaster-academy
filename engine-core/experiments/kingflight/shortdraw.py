"""Check the repetition at opening offset 111 using deeper independent postgame searches."""
from start import json,sys,here,digest,configure,Path,chess
sys.path.insert(0,str(here.parent/'initiative'))
from review import analyze
ref=Path(sys.argv[1])
ids=json.loads((here/'builds.json').read_text())
path=here/'reply-fast-3.jsonl'
h,_,pair,_=map(json.loads,path.read_text().splitlines())
assert pair['index']==111 and digest(ref)==ids['reference']
assert h['engine_sha256']==[ids['reply'],ids['reference']]
g=next(g for g in pair['games'] if not g['white'])
assert g['termination']=='THREEFOLD_REPETITION' and g['score']==0.5
b=chess.Board()
for t in pair['opening'].split():b.push_uci(t)
with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=120) as sf:
    assert configure(sf,True)==pair['reference']
    for i,t in enumerate(g['moves'].split()):
        if b.turn:
            free=analyze(sf,b,350000)
            m=b.parse_uci(t)
            actual=free if free['move']==t else analyze(sf,b,350000,m)
            print(json.dumps(dict(turn=b.fullmove_number,fen=b.fen(),depth=g['search'][i][1],
                                  played=actual,alternative=free)),flush=True)
        b.push_uci(t)
assert b.is_repetition(3)
