"""Fixed budget tactical answers with and without threat scoring."""
import sys,json
from pathlib import Path
import chess.engine
from verify import here, digest, require
from review import analyze

if __name__=='__main__':
    nodes=20000
    ids=json.loads((here/'builds.json').read_text())
    paths=list(map(Path,sys.argv[1:]))
    require(list(map(digest,paths))==[ids['previous'],ids['guard']])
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
    prior=json.loads((here/'tactics.json').read_text())['guard']
    print(json.dumps(dict(nodes=nodes,positions=len(positions),previous=len(a),guard=len(b),
                          gained=sorted(b-a),lost=sorted(a-b),
                          gain_both=sorted((b-a).intersection(prior['gained'])),
                          loss_both=sorted((a-b).intersection(prior['lost']))),indent=2))
