"""Review the two two-second controls, replaying all previous moves on every call."""
from pathlib import Path
import json,sys,chess.engine
here=Path(__file__).resolve().parent
sys.path[:0]=[str(here.parent/'initiative'),str(here.parents[1]/'scripts')]
from gauntlet import configure,digest
from review import analyze
from audit import require
ids=json.loads((here/'builds.json').read_text())
sf=Path(sys.argv[1])
require(digest(sf)==ids['reference'])
reviews=[]
with chess.engine.SimpleEngine.popen_uci(str(sf.resolve()),timeout=120) as e:
    require(configure(e,True)==json.loads((here.parent/'kingnet/verified.json').read_text())['reference'])
    for row in map(json.loads,(here/'start.jsonl').read_text().splitlines()):
        require(row['hashes']==[ids['challenge'],ids['reference']])
        g=row['game']
        b=chess.Board()
        candidates=[]
        trail=[]
        for i,token in enumerate(g['moves'].split()):
            mv=b.parse_uci(token)
            if i%2==g['white'] and i<48:
                choice=analyze(e,b,100000)
                played=choice if choice['move']==token else analyze(e,b,100000,mv)
                trail.append(dict(ply=i+1,move=b.san(mv),alternative=choice['san'],
                    before=choice['score'],forced=played['score']))
                if choice['move']!=token and choice['score']>=-250:
                    candidates.append((choice['score']-played['score'],i,b.copy(),mv))
            b.push(mv)
        require(candidates)
        _,i,board,mv=max(candidates,key=lambda x:x[0])
        best=analyze(e,board,1500000)
        other=analyze(e,board,1500000,board.parse_uci(best['move']))
        actual=analyze(e,board,1500000,mv)
        reviews.append(dict(color='black' if g['white'] else 'white',trail=trail,ply=i+1,fen=board.fen(),
           played=actual,free=best,alternative=other,gap=other['score']-actual['score']))
print(json.dumps(reviews,indent=2))
