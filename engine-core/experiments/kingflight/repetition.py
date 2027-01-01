"""Use original game history to screen each White choice in round 148."""
from start import here, configure, digest, chess, sys, json, Path
sys.path.insert(0,str(here.parent/'initiative'))
from review import analyze
ids=json.loads((here/'builds.json').read_text())
path=Path(sys.argv[1])
h,_,r,last=map(json.loads,(here/'king-second-1.jsonl').read_text().splitlines())
assert last['complete'] and h['engine_sha256']==[ids['king'],ids['reference']]
assert r['index']==147 and digest(path)==ids['reference']
g=next(g for g in r['games'] if g['white']==0)
assert g['score']==.5 and g['termination']=='THREEFOLD_REPETITION'
b=chess.Board()
for t in r['opening'].split():b.push_uci(t)
assert b.ply()==16
positions=[]
previous=[]
for i,t in enumerate(g['moves'].split()):
    assert not b.is_game_over()
    m=b.parse_uci(t)
    if b.turn:
        positions.append((b.copy(),m))
    b.push(m)
    previous.append((b.ply(),' '.join(b.fen().split()[:4])))
assert b.is_repetition(3) and b.ply()==150 and len(positions)==67
repeats=[j for j,key in previous if key==previous[-1][1]]
assert len(repeats)==3
with chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=180) as sf:
    assert configure(sf,True)==r['reference']
    screen=[]
    for board,m in positions:
        ref=analyze(sf,board,60000)
        screen.append(dict(turn=board.fullmove_number,fen=board.fen(),played=board.san(m),ref=ref))
    selected=sorted(range(len(screen)),key=lambda i:-screen[i]['ref']['score'])[:2]
    deep=[]
    for ix in sorted(set(selected+[len(positions)-1])):
        board,m=positions[ix]
        ref=analyze(sf,board,1000000)
        moves={m,board.parse_uci(ref['move']),board.parse_uci(screen[ix]['ref']['move'])}
        alternatives={board.san(q):analyze(sf,board,1000000,q) for q in sorted(moves,key=lambda q:q.uci())}
        deep.append(dict(turn=board.fullmove_number,played=board.san(m),ref=ref,alternatives=alternatives))
    print(json.dumps(dict(repeated_plies=repeats,final=b.fen(),screen=screen,rechecks=deep),indent=2))
