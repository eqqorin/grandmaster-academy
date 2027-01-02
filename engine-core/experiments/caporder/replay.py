"""Use the prior independent tools with this study's paths and job names."""
from pathlib import Path
import sys,json
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'invasion'))
sys.path.insert(0,str(HERE.parent/'rim'))
import turns
if sys.argv[1]=='turns':
    turns.HERE=HERE
    print(json.dumps({k:turns.scan(k) for k in ('caporder-external','caporder-parent')},indent=2))
else:
    sys.path.pop(0)
    import replay
    replay.HERE=HERE
    replay.replay(sys.argv[1])
