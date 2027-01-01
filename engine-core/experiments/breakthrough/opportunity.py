"""Reassess the one promising opening from the initial postgame scan."""
from start import here,Path,sys,chess,json,configure,digest
from contextlib import ExitStack
sys.path.insert(0,str(here.parent/'initiative'))
from review import analyze
ids=json.loads((here/'builds.json').read_text())
sf_path,us_path=map(Path,sys.argv[1:])
assert digest(sf_path)==ids['reference'] and digest(us_path)==ids['finish']
rows=list(map(json.loads,(here/'initial-timeline.jsonl').read_text().splitlines()))
short=[(r['tag'],r['index'],r['white'],t['turn']) for r in rows for t in r['screen'] if t['reference']['score']>=100]
assert short==[('stride-swift',28,True,j) for j in (17,21)]
row=json.loads((here/'stride-swift.jsonl').read_text().splitlines()[1])
g=next(g for g in row['games'] if not g['white'])
assert row['index']==28 and g['score']==0
b=chess.Board()
for move in row['opening'].split():b.push_uci(move)
with ExitStack() as stack:
    sf,us=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=180)) for p in (sf_path,us_path)]
    assert configure(sf,True)==row['reference']
    configure(us)
    for i,t in enumerate(g['moves'].split()):
        turn=b.fullmove_number
        if turn>23:break
        m=b.parse_uci(t)
        if 17<=turn<=23:
            n,d=g['search'][i]
            free=analyze(sf,b,150000)
            actual=free if free['move']==t else analyze(sf,b,150000,m)
            result=dict(fen=b.fen(),turn=turn,white=b.turn,played=b.san(m),free=free,actual=actual)
            if turn==21 and b.turn:
                tries=[analyze(us,b,v) for v in [n,n*4,1600000]]
                deep=analyze(sf,b,1200000)
                opts={b.san(m),'c3',deep['san'],*(r['san'] for r in tries)}
                forced={s:analyze(sf,b,1200000,b.parse_san(s)) for s in sorted(opts)}
                result.update(crownforge=tries,deep=deep,forced=forced)
            print(json.dumps(result),flush=True)
        b.push(m)
