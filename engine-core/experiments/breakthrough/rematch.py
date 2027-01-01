"""The repeated opening is reported on its own, never in the fresh series."""
from pathlib import Path
import json,sys
import verify as v
v.ids=json.loads((v.here/'builds.json').read_text())
ref=Path(sys.argv[1])
v.require(v.digest(ref)==v.ids['reference'])
v.audit('rematch',28,1,1000,None,'finish','reference')
proof=v.verify(ref,[v.here/'rematch.json'],[v.book])
v.require(proof['games']==2)
v.record(v.here/'rematch-verified.json',proof)
