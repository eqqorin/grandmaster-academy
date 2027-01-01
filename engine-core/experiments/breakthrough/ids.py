import json,sys,hashlib
from pathlib import Path
here=Path(__file__).resolve().parent
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
work,rel,sf=map(Path,sys.argv[1:])
ids=json.loads((here.parent/'initiativeplay/builds.json').read_text())
out=dict(direct=sha(rel),reference=sha(sf),suite=sha(here/'development.pgn'))
assert all(out[k]==ids[k] for k in ('direct','reference'))
for k in ('stride','finish'):
    if (work/k).is_file():out[k]=sha(work/k)
print(json.dumps(out,indent=2))
