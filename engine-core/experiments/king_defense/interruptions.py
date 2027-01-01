"""Check emergency choices before the first completed iteration, at a single node."""
from contextlib import ExitStack
from pathlib import Path
import json
import sys
import chess.engine
from short_clock import HERE, CORE
from assess import configure, digest, result


def evaluate(paths):
    data=json.loads((CORE.parent/'assets/problems.json').read_text())
    seen=set()
    old_hits=new_hits=0
    changed=[]
    with ExitStack() as stack:
        engines=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p),timeout=120)) for p in paths]
        for engine in engines:
            configure(engine)
        for key,fen,line,_,theme in data:
            if theme=='mateIn1' or fen in seen:
                continue
            seen.add(fen)
            b=chess.Board(fen)
            previous,final=[result(e,b,1) for e in engines]
            if any(v['depth']!=0 or v['nodes']!=1 for v in (previous,final)):
                raise ValueError('Expected an interrupted first iteration')
            if previous['move']==line[0]:
                old_hits+=1
            if final['move']==line[0]:
                new_hits+=1
            if (previous['move']==line[0])!=(final['move']==line[0]):
                changed.append([key,previous['move'],final['move'],line[0]])
    if len(seen)!=1279:
        raise ValueError('Incomplete sample')
    return dict(sha256=list(map(digest,paths)),nodes=1,count=len(seen),old=old_hits,
                final=new_hits,columns=['id','old','final','answer'],changed=changed)


if __name__=='__main__':
    report=evaluate([Path(p).resolve() for p in sys.argv[1:]])
    print(report['old'],report['final'],len(report['changed']))
    (HERE/'interruptions.json').write_text(json.dumps(report,separators=(',',':'))+'\n')
