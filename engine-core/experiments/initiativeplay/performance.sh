set -euo pipefail
python3 - "$BZ" "$V" "$SITE" <<'PY'
from pathlib import Path
import json,sys,hashlib,re
here,work,site=map(Path,sys.argv[1:])
sha=lambda p:hashlib.sha256((p/'gma_engine_bg.wasm').read_bytes()).hexdigest()
ids={'wasm':sha(site/'src/engine/wasm')}
assert ids['wasm']==json.loads((here.parent/'kingnet/builds.json').read_text())['wasm']
for name in ['activity','forcing']:
    checks=(work/(name+'-checks.log')).read_text()
    assert 'test result: FAILED' not in checks and '1279 positions matched at 10000 nodes. Perft 4 passed.' in checks
    tests=sum(map(int,re.findall('test result: ok. (\\d+) passed;',checks)))
    assert tests>=70
    ids[name+'_wasm']=sha(work/(name+'-wasm'))
    assert ids[name+'_wasm'] in checks
    ids[name+'_tests']=tests
(here/'performance-builds.json').write_text(json.dumps(ids,indent=2)+'\n')
PY
node "$BZ/perf.mjs" "$SITE/src/engine/wasm" "$V/activity-wasm" "$V/forcing-wasm" > "$BZ/perf.json"
