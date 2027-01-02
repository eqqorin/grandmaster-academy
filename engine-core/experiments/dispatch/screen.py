"""Verify the startup screen and freeze the selected binaries before play."""
import json
from pathlib import Path
import re
import sys

from prepare import HERE, digest, NAMES, require
from probe import OLD, load, audit, positions, binaries


def screen(work, default, reference):
    timing = load(HERE/'timing.json')
    samples = load(HERE/'times.json')
    native = load(HERE/'native.json')
    require(timing==audit(samples,native,positions()))
    main = timing['nodes 12000']
    def startup(k):
        return main[k]['remaining']['us']['startup'][0]
    require(startup('buffer') < startup('spawn'))
    paths = binaries(work)
    engines = [digest(default), digest(paths['buffer']), digest(reference)]
    last = load(OLD/'screen.json')
    require(engines[::2] == last['engines'][::2] and len(set(engines))==3)
    require((HERE/'parity.txt').read_bytes()==(OLD/'parity.txt').read_bytes()==(work/'parity.txt').read_bytes())
    checks={}
    for name, exe in paths.items():
        log = (work/f'{name}.log').read_text()
        n = sum(map(int,re.findall(r'test result: ok\. (\d+) passed',log)))
        require(n==71 and 'FAILED' not in log)
        require(digest(exe)==samples['builds'][name])
        checks[name]=dict(tests=n,engine=digest(exe),sources={path:digest(work/name/'src'/path)
            for path in ('bin/uci.rs','search.rs','tt.rs')})
    names=('PLAN.md','prepare.py','worker.rs','protocol.rs','isolation.rs','build.sh',
           'probe.py','native.json','times.json','timing.json','browser.sh','parity.txt',
           'screen.py','grid.json','grid.rs','grid.sh','scan.rs','scan.py')
    return dict(engines=engines,selected='buffer',tests=checks,
                web=digest(work/'web/wasm/gma_engine_bg.wasm'),
                old_series=digest(OLD/'series.json'),book=digest(OLD/'development.pgn'),
                sources={p:digest(HERE/p) for p in names})


if __name__=='__main__':
    print(json.dumps(screen(*map(Path,sys.argv[1:])),indent=2))
