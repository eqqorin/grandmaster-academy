"""Check the four separately selected color-reversed pairs after the draw."""
import sys,json
from pathlib import Path
import verify as v
from audit import record,require
here=v.here
ids=json.loads((here/'builds.json').read_text())
ids['net']=json.loads((here.parent/'kingnet/builds.json').read_text())['net']
v.ids=ids
files=[]
for model in ['activity','direct','net','forcing']:
    tag='round-'+model
    v.audit(tag,159,1,500,None,model,'reference')
    files.append(here/(tag+'.json'))
proof=v.verify(Path(sys.argv[1]),files,[v.book])
require(proof['games']==8)
record(here/'follow.json',proof)
