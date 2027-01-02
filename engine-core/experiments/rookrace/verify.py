"""Reconcile the compiled artifact, Clippy output, tests and integer validation."""
from pathlib import Path
import sys
import json
import re

from materialize import HERE, digest, require


def checks(work):
    log = (work / 'build.log').read_text()
    red = (work / 'red.log').read_text()
    require('rook side estimate 382' in red and '1 failed' in red)
    require('Finished '+chr(96)+'dev'+chr(96) in log and 'warning:' not in log and 'FAILED' not in log)
    tests = sorted(re.findall(r'^test (\S+) \.\.\. ok$', log, flags=re.M))
    require(len(tests) == sum(map(int, re.findall(r'test result: ok\. (\d+) passed', log))))
    require({'start','kiwipete','avoid_mate_in_three_if_four_is_available',
             'search::tests::discount_a_drawn_rook_conversion'} <= set(tests))
    require(sum('conversion::tests' in t for t in tests) == 3)
    files = {k: digest(work / 'trial' / k) for k in
             ('target/release/uci', 'target/release/eval_probe', 'src/search.rs', 'src/eval.rs',
              'src/search/conversion.rs', 'src/search/geometry.rs', 'src/search/tree.rs')}
    for name in ('geometry.rs', 'conversion.rs', 'tree.rs'):
        require(files['src/search/' + name] == digest(HERE / name))
    metrics = json.loads((HERE / 'metrics.json').read_text())
    train = json.loads((HERE / 'training.json').read_text())
    require(files['target/release/eval_probe'] == metrics['trial'])
    require(metrics['regression'][0] == 382 and abs(metrics['regression'][1]) < 200)
    for fold in ('validation', 'test'):
        require(metrics[fold]['exact'] == train['splits'][fold]['positions'])
    return dict(files=files, clippy=True, tests=tests, red_then_green=metrics['regression'],
                matched=sum(metrics[f]['exact'] for f in ('validation','test')))


if __name__ == '__main__':
    print(json.dumps(checks(Path(sys.argv[1])), indent=2))
