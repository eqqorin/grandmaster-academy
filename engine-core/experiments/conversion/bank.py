"""Fixed budget tactical answers with and without the pressure patch."""
import sys,json
from pathlib import Path
import chess.engine
from verify import here, digest, require
from review import analyze

if __name__=='__main__':
    require(len(sys.argv) in (3,4))
    revised=len(sys.argv)==4
    variant='revised' if revised else 'combined'
    nodes=int(sys.argv[3]) if revised else 20000
    require(nodes in (10000,20000))
    ids=json.loads((here/('builds.json' if revised else 'deeper-builds.json')).read_text())
    paths=list(map(Path,sys.argv[1:3]))
    require(list(map(digest,paths))==[ids['history'],ids[variant]])
    bank=json.loads((here.parents[2]/'assets/problems.json').read_text())
    positions={r[1]:r for r in bank if r[4]!='mateIn1'}
    require(len(positions)==1279)
    results=[]
    for path in paths:
        correct=set()
        with chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120) as engine:
            for key,fen,line,*_ in positions.values():
                r=analyze(engine,chess.Board(fen),nodes)
                require(r['depth']>0 and 0<r['nodes']<=nodes)
                if r['move']==line[0]:
                    correct.add(key)
        results.append(correct)
    a,b=results
    prior=json.loads((here/'tactics.json').read_text())['pressure']
    print(json.dumps(dict(nodes=nodes,positions=len(positions),history=len(a),**{variant:len(b)},
                          gained=sorted(b-a),lost=sorted(a-b),
                          gain_both=sorted((b-a).intersection(prior['gained'])),
                          loss_both=sorted((a-b).intersection(prior['lost']))),indent=2))
