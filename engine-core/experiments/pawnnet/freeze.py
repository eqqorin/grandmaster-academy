"""Validate screens and bind data and code to the pre-match record."""
from pathlib import Path
import json
import sys

from corpus import HERE, ROOT, load, require, digest
from selection import diff, BENCH
from compare import verify


def screen(wasm):
    old = ROOT / 'levers/storm'
    prev = load(old / 'screen.json')
    meta = load(HERE / 'checks.json')
    fit = load(HERE / 'fit.json')
    bench = load(HERE / 'bench.json')
    trial = meta['files']['target/release/uci']
    require(trial == bench['engine'] == load(HERE / 'network.json')['engine'])
    require(load(HERE / 'changes.json') == diff(load(BENCH), bench))
    require(load(HERE / 'evaluation.json') == verify(HERE, load(HERE / 'extra.json')))
    require(fit['choice'] == min(fit['validation_grid'], key=lambda x: x['mse']))
    require(fit['sha256'] == digest(HERE / 'weights.rs') == meta['files']['src/eval/weights.rs'])
    require(meta['files']['src/eval/network.rs'] == digest(HERE / 'network.rs'))
    require(meta['samples'] == meta['matched'] == fit['inputs']['raw'])
    require(meta['clippy'] and meta['reserved_overlap'] == 0)
    require((HERE / 'parity.txt').read_bytes() == (old / 'parity.txt').read_bytes())
    files = ('PLAN.md corpus.py inputs.json label.py sampling.json fit.py fit.json weights.rs '
             'network.rs tests.rs materialize.py build.sh parity.sh consistency.py checks.json '
             'parity.txt network.json extra.json evaluation.json bench.json changes.json compare.py '
             'run.py freeze.py ../lifts/screen.py ../levers/branches_cf.py ../levers/evaluation.json '
             '../levers/parent.json ../races/replay.mjs ../races/tactics.mjs ../../scripts/gauntlet.py')
    return dict(engines=[prev['engines'][0], trial, *prev['engines'][2:]], wasm=digest(wasm),
                book=prev['book'], prior=digest(old / 'series.json'),
                sources={name: digest(HERE / name) for name in files.split()})


if __name__ == '__main__':
    print(json.dumps(screen(Path(sys.argv[1])), indent=2))
