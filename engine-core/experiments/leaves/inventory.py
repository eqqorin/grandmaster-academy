"""Bundle the observed test names, toolchain and copied source hashes for the local build."""
import json
import sys
import subprocess
from pathlib import Path
from traces import HERE, require, digest


def inventory(work):
    trial=work/'trial'
    log=(work/'build.log').read_text().splitlines()
    tests=[line[5:-7] for line in log if line.startswith('test ') and line.endswith(' ... ok')]
    require(len(tests)==76 and 'kiwipete' in tests)
    require(not any('failed.' in line or 'FAILED' in line or line.startswith('warning:') for line in log))
    require(any('Finished ' in line and 'dev' in line for line in log))
    parity=(trial/'parity.txt').read_text().strip()
    require(parity=='1279 positions matched at 10000 nodes. Perft 4 passed.' and parity in log)
    red=[l for l in (work/'red.log').read_text().splitlines() if l.startswith('test eval::pair_tests::')]
    require(len(red)==2 and sum('FAILED' in l for l in red)==1)
    require('pawn cache contamination' in (work/'red.log').read_text())
    require(len([t for t in tests if t.startswith('eval::pair_tests::')])==2)
    require(digest(trial/'src/pair_params.rs')==digest(HERE/'weights.rs'))
    require(digest(trial/'src/eval.rs')=='d5a06762b6614168790202778d32ab51018a786fc2bcd843b2f29a7df46566e4')
    sources={k:digest(trial/'src'/k) for k in [
        'eval.rs','params.rs','lib.rs','escapes.rs','pair_params.rs','bin/leaf_probe.rs',
        'tt.rs','tt/slot.rs','search.rs','search/emergency.rs','bin/uci.rs','bin/budget.rs']}
    def version(command):
        return subprocess.check_output(command.split(),text=True).strip()
    return dict(toolchain=[version(k) for k in ('rustc -V','cargo -V','wasm-bindgen -V','node --version')],
                trial_sources=sources,baseline=sorted(red),clippy='--all-targets -- -D warnings',
                tests=sorted(tests),parity=parity,uci=digest(trial/'target/release/uci'),
                probe=digest(trial/'target/release/leaf_probe'),browser=digest(trial/'wasmcheck/wasm/gma_engine_bg.wasm'))


if __name__=='__main__':
    print(json.dumps(inventory(Path(sys.argv[1])),indent=2))
