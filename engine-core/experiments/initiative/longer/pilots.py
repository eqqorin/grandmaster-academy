"""Screen two small checking-move experiments, always against the website build."""
import sys
from pathlib import Path
import json
from start import here, require, digest
sys.path.insert(0, str(here.parent))
from check import line, measure
from retry import positions
import chess.engine

def record(path, result):
    require(digest(path)==result['binary'])
    with chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120) as engine:
        selected=[dict(round=r['round'],side=r['side'],played=r['selected']['played'],reference=r['free']['san'],
                       **line(engine,b,n)) for b,(n,_),r in positions()]
    return dict(binary=digest(path),solved=result['solved'],mean_depth=result['meanDepth'],
                prior_failures=result['cases'],selected=selected)

if __name__=='__main__':
    hashes=json.loads((here.parent/'builds.json').read_text())
    reports={}
    for key,exe in zip(['release','direct','frontier'],map(Path,sys.argv[1:4]),strict=True):
        if key=='release': require(digest(exe)==hashes[key])
        run=measure(exe) if len(sys.argv)==4 else json.loads((Path(sys.argv[4])/({'release':'candidate'}.get(key,key)+'.json')).read_text())
        if key=='release': baseline=set(run['hits'])
        reports[key]=record(exe,run)
        reports[key].update(gains=sorted(set(run['hits'])-baseline),losses=sorted(baseline-set(run['hits'])))
    print(json.dumps(reports,indent=2))
