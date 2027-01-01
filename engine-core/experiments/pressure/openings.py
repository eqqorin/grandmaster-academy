"""Future development openings, excluding the three kingnet books."""
from pathlib import Path
from runpy import run_path
import json
import subprocess as sp
import sys
E=Path('engine-core/experiments').resolve()
study=run_path(str(E/'rookhold/openings.py'))
future=study['future']
audit=json.loads((E/'rookwins/uncover/overlap.json').read_text())
pin=audit['other']
assert pin=='ce4ad518b31d655e5179b7bc55e16f93160ecd29'
cache,dest=map(Path,sys.argv[1:3])
study['configure'](cache)
future.SEED=36142709
future.WIDTH=2
future.COUNT=64
future.PRIOR.append(E/'rookhold/development.pgn')
for k,v in audit['books'].items():
    name='kingnet/'+k+'.pgn'
    out=cache/name
    out.parent.mkdir(exist_ok=True,parents=True)
    if not out.exists():
        raw=sp.check_output(['git','show',pin+':engine-core/experiments/'+name])
        with out.open('xb') as f:f.write(raw)
    future.require(future.digest(out)==v['sha256'])
    future.PRIOR.append(out)
future.require(len(future.provenance())==len(future.PRIOR))
if len(sys.argv)==4:future.make(dest,Path(sys.argv[3]))
print(json.dumps(future.audit(dest),indent=2))
