"""Confirm which network the published search actually uses."""
import json,sys
from pathlib import Path
from start import here,digest,require
native,site=map(Path,sys.argv[1:])
ids=json.loads((here/'builds.json').read_text())
wasm=site/'src/engine/wasm/gma_engine_bg.wasm'
net=site/'engine-core/net/gma-net-v1.nnue'
require(digest(native)==ids['direct'] and digest(wasm)==ids['wasm'])
data=net.read_bytes()
result={'model':digest(net),'bytes':len(data)}
for key,file in [('native_offset',native),('wasm_offset',wasm)]:
    result[key]=file.read_bytes().find(data)
    require(result[key]>=0 and len(data)==402092)
require('cfg!(gma_starter_net)' in (site/'engine-core/src/search.rs').read_text())
require((site/'engine-core/src/params.rs').read_text().strip()=='pub const PARAMS: EvalParams = seed();')
print(json.dumps(result,indent=2))
