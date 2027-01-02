"""Require a clear diagnostic record and ensure normal searches are unchanged."""
import json
from pathlib import Path
import re
import sys
from branches_cf import HERE, require, digest, load


def report(d):
    work=d/'continuation'
    log=(d/'driver.log').read_text()
    require('0 passed; 2 failed' in log and 'Finished `dev`' in log and 'warning:' not in log)
    count=sum(map(int,re.findall(r'test result: ok\. (\d+) passed',log)))
    require(count==76 and 'route_and_failure_only ... ok' in log and 'archived_continuations ... ok' in log)
    files={k:digest(work/k) for k in ['target/release/uci','src/bin/uci.rs','src/bin/continuation.inc','src/bin/continuations.tsv']}
    require(all(v in log for v in files.values()))
    cases=(work/'src/bin/continuations.tsv').read_text().splitlines()
    simulated=sum(s.split('\t')[-1]!='-' for s in cases)
    known=[s.split('\t')[-2:] for s in cases if s.split('\t')[-2]!='-']
    require(len(cases)==1039 and simulated==498 and len(known)==3)
    original=load(HERE/'bench-rescue.json')
    fresh=load(HERE/'bench-driver.json')
    before,after=original.pop('engine'),fresh.pop('engine')
    require(original==fresh and after==files['target/release/uci'])
    require(before==load(HERE/'screen.json')['engines'][1])
    return dict(tests=count,clippy=True,base=before,files=files,simulated=len(cases),
                matched=simulated,stalls=known,bench=digest(HERE/'bench-driver.json'),same_answers=True,
                sources={f:digest(HERE/f) for f in ['driver.sh','driver.py','continuation.rs',
                        'continuation.tests','prior.json','forecast.json','driver_check.py']})


if __name__=='__main__':
    print(json.dumps(report(Path(sys.argv[1])),indent=2))
