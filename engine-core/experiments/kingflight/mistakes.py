"""Compare alternatives after each game finishes. No search results enter a live game."""
from contextlib import ExitStack
from start import here, configure, digest, chess, sys, json, Path
sys.path.insert(0,str(here.parent/'initiative'))
from review import analyze
ids=json.loads((here/'guard-builds.json').read_text())
extra=sys.argv[-1]=='longer'
folder=here/'longer' if extra else here
games=list(map(json.loads,(folder/'guard-start.jsonl').read_text().splitlines()))
assert len(games)==2
assert digest(folder/'guard-start.jsonl')==json.loads((folder/'guard-standard.json').read_text())['log_sha256']

def investigate(engines,g):
    sf=engines['reference']
    b=chess.Board()
    choices=[]
    positions=[]
    for i,t in enumerate(g['moves'].split()):
        m=b.parse_uci(t)
        if i%2==g['white'] and b.fullmove_number<=22:
            free=analyze(sf,b,70000)
            played=free if m.uci()==free['move'] else analyze(sf,b,70000,m)
            n,d=g['search'][i]
            choices.append(dict(turn=b.fullmove_number,played=b.san(m),alternative=free['san'],
                                before=free['score'],forced=played['score'],gap=free['score']-played['score'],
                                nodes=n,depth=d))
            positions.append((b.copy(),m))
        b.push(m)
    assert b.is_checkmate() and g['score']==0 and len(choices)==22
    candidates=[ix for ix,r in enumerate(choices) if r['before']>=-150]
    ranked=sorted(candidates,key=lambda i:-choices[i]['gap'])[:2]
    reviews=[]
    for i in ranked:
        b,m=positions[i]
        free=analyze(sf,b,1000000)
        opts={m,b.parse_san(choices[i]['alternative']),b.parse_uci(free['move'])}
        picks={}
        for k,scale in [('guard',1),('king',1),('guard',4),('king',4)]:
            pick=analyze(engines[k],b,scale*choices[i]['nodes'])
            picks[k+'-'+str(scale)]=pick
            opts.add(b.parse_uci(pick['move']))
        forced={b.san(q):analyze(sf,b,1000000,q) for q in sorted(opts,key=lambda q:q.uci())}
        reviews.append(dict(fen=b.fen(),item=choices[i],free=free,picks=picks,forced=forced,
                            gap=forced[free['san']]['score']-forced[b.san(m)]['score']))
    return dict(white=not g['white'],screen=choices,reviews=reviews)

with ExitStack() as stack:
    engines={}
    for k,p in zip(['reference','guard','king'],sys.argv[1:4],strict=True):
        assert digest(Path(p))==ids[k]
        e=stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(Path(p).resolve()),timeout=240))
        if k=='reference':
            assert configure(e,True)==games[0]['reference']==games[1]['reference']
        else:
            configure(e)
        engines[k]=e
    rows=games if len(sys.argv)<6 else [games[int(sys.argv[4])]]
    for row in rows:
        assert row['ms']==(3000 if extra else 1000) and row['hashes']==[ids['guard'],ids['reference']]
        print(json.dumps(investigate(engines,row['game'])),flush=True)
