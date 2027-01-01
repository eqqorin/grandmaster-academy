"""Repeat the verified opening misses on an arbitrary Crownforge binary.

An engine can find another good move. Only grade alternatives with an
independent recorded check. Keep unknown answers separate for later review.
"""
from start import chess, sys, here, Path, json, configure, digest
sys.path.insert(0,str(here.parent/'initiative'))
from review import analyze

def defend(engine,item):
    selected=item['selected']
    g=next(json.loads(line)['game'] for line in (here/(item['trial']+'-start.jsonl')).read_text().splitlines()
           if json.loads(line)['game']['white']!=item['white'])
    b=chess.Board()
    for t in g['moves'].split():
        if b.fullmove_number==selected['turn'] and b.turn==item['white']: break
        b.push_uci(t)
    assert b.fen()==item['fen'] and b.san(b.parse_uci(t))==selected['actual']
    ref=item['forced']
    best=max(v['score'] for v in ref.values())
    output=[]
    for nodes in (item['nodes'],4*item['nodes']):
        r=analyze(engine,b,nodes)
        v=ref.get(r['san'])
        gap=best-v['score'] if v else None
        output.append(dict(nodes=nodes,chosen=r['san'],depth=r['depth'],score=r['score'],gap=gap))
    return dict(trial=item['trial'],white=item['white'],turn=selected['turn'],actual=selected['actual'],tests=output)

if __name__=='__main__':
    path=Path(sys.argv[1])
    items=list(map(json.loads,(here/'opening.jsonl').read_text().splitlines()))
    assert len(items)==4
    with chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120) as us:
        configure(us)
        tests=[defend(us,r) for r in items if r['rechecked_gap']>=100]
    print(json.dumps(dict(sha=digest(path),positions=tests),indent=2))
