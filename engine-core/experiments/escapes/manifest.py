"""Recreate pre-match hashes from the verified Rust and browser builds."""
from pathlib import Path
import json
import re
import sys

from rank import rank, HERE, LIFTS, LABELS, require, digest, load
from decisions import review


def manifest(work):
    selection=rank(HERE)
    require(selection==load(HERE/'comparison.json'))
    require(review()==load(HERE/'geometry.json'))
    chosen=selection['selected']
    ref=load(LIFTS/'screen.json')['engines'][2]
    keys=['default',chosen,'combined']
    ids=[selection['results'][name]['binary'] for name in keys]
    ids.insert(2,ref)
    files=['PLAN.md','compose.py','keys.py','keys.json','escapes.rs','prepare.py','build.sh',
           'decisions.py','geometry.json','trials.py','rank.py','comparison.json','browser.sh',
           'manifest.py','parity.txt','revalue.py','costs.json','review.json','outcomes.py','outcomes.json','../races/replay.mjs','../races/source.mjs','../races/tactics.mjs',
           '../lifts/bench-default.json','../lifts/bench-combined.json']
    tests={}
    for name in LABELS:
        files.extend([f'early-{name}.json',f'exact-{name}.json'])
        if name in LABELS[:2]:
            continue
        files.append(f'bench-{name}.json')
        require(digest(work/f'{name}-uci')==selection['results'][name]['binary'])
        root=work/name
        src=root/'combined/shelter/src'
        require(digest(src/'escapes.rs')==digest(HERE/'escapes.rs'))
        log=(root/'tests.log').read_text()
        counts=re.findall(r'test result: ok\. (\d+) passed; 0 failed',log)
        n=sum(map(int,counts))
        require(n==67 and 'test result: FAILED' not in log)
        tests[name]=dict(passed=n,search=digest(src/'search.rs'),evaluation=digest(src/'eval.rs'))
    require((work/'parity.txt').read_text().strip()=='1279 positions matched at 10000 nodes. Perft 4 passed.')
    require(digest(work/'parity.txt')==digest(HERE/'parity.txt'))
    return dict(engines=ids,selected=chosen,tests=tests,wasm=digest(work/'web/wasm/gma_engine_bg.wasm'),
                sources={k:digest(HERE/k) for k in files})


if __name__=='__main__':
    print(json.dumps(manifest(Path(sys.argv[1])),indent=2))
