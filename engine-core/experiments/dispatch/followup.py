"""Reconcile the unmodified and two postgame scratch builds."""
from pathlib import Path
import json
import re
import sys
from prepare import HERE, require, digest


def load(path):
    return json.loads(path.read_text())


def build(folder):
    require('shorter forced mate after d3f1' in (folder/'before.log').read_text())
    before=load(HERE.parent/'escapes/bench-both.json')
    data={}
    for name,log,bench,record in [('mate','guard.log','guard-bench','guard'),
                                  ('defending','defending-tests.log','defending-bench','defending')]:
        root=folder/name
        testlog=(folder/log).read_text()
        count=sum(map(int,re.findall(r'test result: ok\. (\d+) passed',testlog)))
        require(count==72 and 'FAILED' not in testlog)
        exe=digest(root/'target/release/uci')
        decisions=load(HERE/(bench+'.json'))
        require(exe==decisions['engine']==load(HERE/(record+'.json'))['engine'])
        require((root/'parity.txt').read_bytes()==(HERE/'parity.txt').read_bytes())
        require((root/'tests/defensive_mate.rs').read_bytes()==(HERE/'defensive_mate.rs').read_bytes())
        data[name]=dict(tests=count,engine=exe,search=digest(root/'src/search.rs'),
                        wasm=digest(root/'wasmcheck/wasm/gma_engine_bg.wasm'),
                        parity=digest(root/'parity.txt'),bench=digest(HERE/(bench+'.json')),
                        same_answers=all(decisions[k]==before[k] for k in before if k!='engine'))
    return dict(initial_failure='shorter forced mate after d3f1',
                parent=load(HERE/'screen.json')['engines'][1],trials=data,
                sources={f:digest(HERE/f) for f in ('defensive_mate.rs','mate.sh','validate.sh',
                                                    'defending.sh','parity.sh','guard.py','narrow.py')})


if __name__=='__main__':
    print(json.dumps(build(Path(sys.argv[1])),indent=2))
