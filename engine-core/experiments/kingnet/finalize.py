"""Extract verification details from the compiler and parity logs without local paths."""
import json,re,subprocess,sys
from pathlib import Path
here=Path(__file__).resolve().parent
work=Path(sys.argv[1])
ids=json.loads((here/'builds.json').read_text())
d={cmd:subprocess.check_output([cmd,'--version'],text=True).strip() for cmd in ['rustc','wasm-bindgen','node']}
for name in ['net','lite','packed']:
    s=(work/(name+'-checks.log')).read_text()
    parity=(work/(name+'-parity.log')).read_text().strip()
    assert '1279 positions matched at 10000 nodes. Perft 4 passed.'==parity
    suites=list(map(int,re.findall(r'test result: ok. (\d+) passed; 0 failed;',s)))
    assert sum(suites)==72+(name=='packed') and 'Finished `dev`' in s
    assert ids[name+'_wasm'] in s and not re.search(r'^error|^warning',s,re.M)
    d[name]=dict(tests=sum(suites),per_suite=suites,clippy='passed with warnings denied',
                 parity=parity,compared_with='net' if name=='packed' else name)
print(json.dumps(d,indent=2))
