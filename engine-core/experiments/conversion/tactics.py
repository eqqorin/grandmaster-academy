"""Compare tactical bank answers from initiative/check.py. Match binary identities first."""
import json,sys
from pathlib import Path
source=Path(__file__).resolve().parent
h=json.loads((source/'builds.json').read_text())
files=[json.loads(Path(p).read_text()) for p in sys.argv[1:]]
assert [b['binary'] for b in files]==[h[t] for t in ['previous','history','pressure']]
control,candidate,trial=files
def compare(a,b):
    return dict(total=1279,was=a['solved'],now=b['solved'],gained=sorted(set(b['hits'])-set(a['hits'])),
                lost=sorted(set(a['hits'])-set(b['hits'])))
print(json.dumps({'history':compare(control,candidate),'pressure':compare(control,trial)},indent=2))
