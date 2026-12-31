"""Regenerate the input manifest from test output and pinned native binaries."""
import sys
from pathlib import Path
import json,re

from scores import digest,load,score
here=Path(__file__).resolve().parent
scratch=Path(sys.argv[1])
comparison=score(here)
if comparison!=load(here/'comparison.json'):
    raise ValueError('Screen mismatch')
trial=comparison['selected']
ref=load(here.parent/'shelter/screen.json')['engines'][2]
ids=[comparison['scores'][name]['binary'] for name in ('default',trial)]+[ref]
tests={}
variants=['order','value','combined']
for name in variants:
    executable=scratch/f'{name}-uci'
    if digest(executable)!=comparison['scores'][name]['binary']:
        raise ValueError('Build mismatch')
    log=(scratch/name/'tests.log').read_text()
    rows=re.findall(r'test result: ok\. (\d+) passed; 0 failed',log)
    tests[name]=sum(map(int,rows))
    if tests[name]!=64 or 'test result: FAILED' in log:
        raise ValueError('Rust tests')
if (scratch/'parity.txt').read_text().strip()!='1279 positions matched at 10000 nodes. Perft 4 passed.':
    raise ValueError('Browser')
names=['costs.py','costs.json','sacrifice.json','validate.py','PLAN.md','study.mjs','sources.json','archive.json','choices.json','diagrams.json','defenders.json',
       'certify.py','certified.json','review_lifts.py','opportunities.json','lifts.rs','prepare.py','build.sh',
       'probe.py','bench.sh','screen.py','scores.py','browser.sh','parity.txt','comparison.json','manifest.py']
for label in ['default','shelter',*variants]:
    names.extend([label+'.json','bench-'+label+'.json'])
sources={f:digest(here/f) for f in names}
print(json.dumps(dict(engines=ids,selected=trial,tests=tests,
                      wasm=digest(scratch/'web/wasm/gma_engine_bg.wasm'),sources=sources),indent=2))
