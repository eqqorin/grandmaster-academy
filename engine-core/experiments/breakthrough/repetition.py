"""Look for practical alternatives before the threefold in the reserved pair."""
from start import here, Path, sys, chess, json, digest, configure
sys.path.insert(0,str(here.parent/'initiative'))
from review import analyze
proof=json.loads((here/'verified.json').read_text())
ids=json.loads((here/'builds.json').read_text())
path=Path(sys.argv[1])
assert digest(path)==proof['sha256']
source=(Path(sys.argv[2]) if len(sys.argv)>2 else here)/'finish-reserve-1.jsonl'
h,r,*_=map(json.loads,source.read_text().splitlines())
assert r['index']==74 and r['reference']==proof['reference'] and h['engine_sha256']==[ids['finish'],ids['reference']]
g=next(g for g in r['games'] if g['white']==1)
assert g['score']==.5 and g['termination']=='THREEFOLD_REPETITION'
b=chess.Board()
for t in r['opening'].split():b.push_uci(t)
turns=[]
for i,t in enumerate(g['moves'].split()):
    if b.turn==chess.BLACK:turns.append((b.copy(),b.parse_uci(t),g['search'][i]))
    b.push_uci(t)
assert b.is_repetition(3) and len(turns)==34
def emit(**values):print(json.dumps(values),flush=True)
with chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=180) as sf:
    assert configure(sf,True)==proof['reference']
    scores=[]
    for j,(b,m,(n,d)) in enumerate(turns):
        best=analyze(sf,b,80000)
        val=best if best['move']==m.uci() else analyze(sf,b,80000,m)
        scores.append((best['score'],best['score']-val['score'],j))
        emit(turn=b.fullmove_number,fen=b.fen(),actual=b.san(m),nodes=n,depth=d,free=best,played=val)
    # Take the best pre-move score, the biggest apparent loss of value, and
    # the replies to queen checks on moves 37 and 41.
    best=max(scores,key=lambda r:r[0])[2]
    drop=max(scores,key=lambda r:r[1])[2]
    for j in sorted({best,drop,37-9,41-9}):
        b,m,_=turns[j]
        deep=analyze(sf,b,600000)
        opts={m, b.parse_uci(deep['move'])}
        lines=sf.analyse(b,chess.engine.Limit(nodes=600000),game=object(),multipv=3)
        for line in lines:opts.add(line['pv'][0])
        tests={b.san(o):analyze(sf,b,600000,o) for o in sorted(opts,key=lambda t:t.uci())}
        emit(deep=b.fullmove_number,fen=b.fen(),actual=b.san(m),free=deep,options=tests)
