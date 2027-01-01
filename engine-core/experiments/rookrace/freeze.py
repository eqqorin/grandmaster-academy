"""Validate all inputs and both benchmarks before freezing the game schedule."""
from pathlib import Path
import json
import sys

from puzzles import HERE, load, require, digest, audit, PREVIOUS
sys.path.insert(0, str(HERE.parent / 'levers'))
from selection import diff, BENCH


def freeze(wasm):
    prev = load(PREVIOUS / 'screen.json')
    check = load(HERE / 'checks.json')
    trial = check['files']['target/release/uci']
    bench = load(HERE / 'bench.json')
    require(bench['engine'] == trial and load(HERE / 'changes.json') == diff(load(BENCH), bench))
    require(load(HERE / 'wide.json') == audit('wide'))
    require(load(HERE / 'old.json') == audit('old'))
    require((HERE / 'parity.txt').read_bytes() == (PREVIOUS / 'parity.txt').read_bytes())
    keys = load(HERE / 'keys.json')
    masks = load(HERE / 'masks.json')['masks']
    require(keys['prior'] == load(PREVIOUS / 'keys.json')['cumulative'])
    require(keys['exercises'] == sum(x['rows'] for x in masks))
    require(keys['total']['checked_moves'] == sum(x['moves'] for x in masks))
    require(keys['cumulative'] == keys['prior'] + keys['exercises'])
    names = ('PLAN.md labels.rs train.py tree.rs training.json geometry.rs conversion.rs '
             'materialize.py regression.rs build.sh verify.py validate.py metrics.json '
             'checks.json wide.py keys.json masks.json puzzles.py wide.json old.json '
             'wide-trial.json old-trial.json wide-parent.json old-parent.json '
             'bench.json changes.json parity.sh parity.txt run.py freeze.py '
             '../levers/legals.py ../lifts/screen.py ../dispatch/defending-bench.json '
             '../races/replay.mjs ../races/tactics.mjs ../../scripts/gauntlet.py')
    return dict(engines=[prev['engines'][0], trial, *prev['engines'][2:]], wasm=digest(wasm),
                book=prev['book'], prior=digest(PREVIOUS / 'series.json'),
                sources={f: digest(HERE / f) for f in names.split()})


if __name__ == '__main__':
    print(json.dumps(freeze(Path(sys.argv[1])), indent=2))
