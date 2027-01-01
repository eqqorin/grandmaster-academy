"""Replay the two persistent mistakes from the first disputed White response."""
from pathlib import Path
import json,sys,chess.pgn
from contextlib import ExitStack
from verify import here, digest, hashes, require
from review import analyze, configure


def probe(r, sf, candidate):
    with (here/'direct-external.pgn').open() as f:
        g=next(g for g in iter(lambda:chess.pgn.read_game(f),None)
               if g.headers['Round']==str(r['round']) and g.headers['Black'].endswith('('+hashes['direct'][:12]+')'))
    b=g.board()
    for m in list(g.mainline_moves())[:r['ply']-1]:
        b.push(m)
    require(b.fen()==r['fen'])
    last=r['choices'][-1]
    ref=r['forced'][last['san']]
    def pv(row):
        board=b.copy()
        return [board.push_san(x.rsplit('.', 1)[-1]) for x in row['line'].split() if not x.endswith('.')]
    front=[]
    for x,y in zip(pv(last),pv(ref)):
        if x!=y:
            break
        front.append(b.san(x))
        b.push(x)
    require(x!=y and b.turn==chess.WHITE and len(front)>0)
    choices=[analyze(candidate,b,c['nodes']) for c in r['choices']]
    options={x,y,*(b.parse_uci(c['move']) for c in choices)}
    scores={b.san(m):analyze(sf,b,1000000,m) for m in sorted(options,key=lambda m:m.uci())}
    return dict(round=r['round'],common=front,fen=b.fen(),predicted=b.san(x),
                reference=b.san(y),choices=choices,forced=scores)


if __name__=='__main__':
    paths=list(map(Path,sys.argv[1:]))
    require(list(map(digest,paths))==[hashes['reference'],hashes['direct']])
    settings=json.loads((here/'verified.json').read_text())['reference']
    rows=json.loads((here/'recheck.json').read_text())
    with ExitStack() as stack:
        sf,cf=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=180)) for p in paths]
        require(configure(sf,True)==settings)
        print(json.dumps([probe(s,sf,cf) for s in rows
                          if s['choices'][0]['move']==s['choices'][-1]['move']],indent=2))
