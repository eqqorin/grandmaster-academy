"""Use the complete quiet-first subset, including positions 368 already solved."""
from ablate import modes
from trace import here, digest, ids, configure, require
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json,os,chess.engine,sys

def test(task):
    name,flag,limit,exe=task
    hits=[]
    with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()),timeout=120,env=dict(os.environ,CF_PROBE=str(flag))) as engine:
        configure(engine)
        for key,b,move in positions:
            r=engine.analyse(b.copy(),chess.engine.Limit(nodes=limit),game=object())
            require(0<r['nodes']<=limit and r['depth']>0)
            if r['pv'][0]==move:hits.append(key)
    actual=set(hits)
    return (name,dict(solved=len(actual),nodes=limit,gain=sorted(actual-baseline),loss=sorted(baseline-actual)))

if __name__=='__main__':
    rel,probe=map(Path,sys.argv[1:])
    require(digest(rel)==ids['direct'] and digest(probe)==ids['probe'])
    positions=[]
    cases={r[1]:r for r in json.loads((here.parents[2]/'assets/problems.json').read_text()) if r[4]!='mateIn1'}
    for key,fen,solution,*_ in cases.values():
        b=chess.Board(fen)
        move=b.parse_uci(solution[0])
        if not (b.gives_check(move) or b.is_capture(move) or move.promotion):
            positions.append((key,b,move))
    baseline=set(json.loads((here/'direct-bank.json').read_text())['hits'])&{k for k,b,m in positions}
    require(len(positions)==279 and len(baseline)==207)
    runs=[(k,f,10000,probe) for k,f in modes.items()]+[('deeper',0,60000,rel)]
    with ThreadPoolExecutor(max_workers=4) as pool:
        out=dict(pool.map(test,runs))
    require(out['release']['gain']==out['release']['loss']==[])
    print(json.dumps(out,indent=2))
