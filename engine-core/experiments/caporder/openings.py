"""Fresh development book, excluding all known prior books and their reflections."""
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
future.SEED=594088601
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
future.PRIOR.append(E/'pressure/development.pgn')
name='kingflight/development.pgn'
other='aee91f2e1e1fef6c4ef6e75ff7c5f8a4ebd548e9'
data=sp.check_output(['git','show',other+':engine-core/experiments/'+name])
out=cache/name
out.parent.mkdir(exist_ok=True,parents=True)
if not out.exists():
    with out.open('xb') as f:f.write(data)
future.require(out.read_bytes()==data)
future.PRIOR.append(out)
future.PRIOR.append(E/'invasion/development.pgn')
future.require(len(future.provenance())==len(future.PRIOR))
if len(sys.argv)==4:future.make(dest,Path(sys.argv[3]))
print(json.dumps(future.audit(dest),indent=2))
