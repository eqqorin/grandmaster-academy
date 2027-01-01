"""Freeze builds used in both match series and the opening lists."""
import json,sys
from pathlib import Path
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parents[1]/'scripts'))
from gauntlet import digest
work,live,sf=map(Path,sys.argv[1:])
prior=json.loads((here.parent/'diagnosis/builds.json').read_text())
assert digest(live)==prior['direct'] and digest(sf)==prior['reference']
result={k:prior[k] for k in ('reference','direct','wasm')}
result.update(suite=digest(here/'development.pgn'),followup=digest(here/'followup.pgn'))
for name in ('net','lite'):
    result[name]=digest(work/name)
    wasm=work/(name+'-wasm')/'gma_engine_bg.wasm'
    if wasm.exists():result[name+'_wasm']=digest(wasm)
if (here/'replication.pgn').exists():result['replication']=digest(here/'replication.pgn')
packed=work/'packed-wasm/gma_engine_bg.wasm'
if packed.exists():result['packed_wasm']=digest(packed)
print(json.dumps(result,indent=2))
