"""Enumerate, verify and play endgames with 3 through 6 intervening pawn files."""
from hashlib import sha256
from pathlib import Path
import json
import os
import subprocess as sub
import sys

HERE = Path(__file__).resolve().parent
BASE = HERE.parent / 'continuation'
DIGESTS = {
    'separated.c': '96030f886ad5d5200c12a579b03eb8db112119a03905dc6c9308a3a9a423e648',
    'reprobe.rs': '77b2b42be640b071875371f78197a41321d8e6b98c5bf0eeea9a501993f56c82',
    'separated.sh': '7a43b278684d76ca74c19d5bcce22b3c882901d5dec25c57ae2fad6da819de1b',
    'reprobe.sh': 'a6616ef27f72eab3bce54b405ba431e6bc02a3237b79516317ff34a490630c77',
    'sample.py': '2b526cb600f78fd5053597b64d13b634d1200e2a5c0c307a77ead148a6bb8cad',
}


def adapt(output, name, changes):
    source = (BASE / name).read_bytes()
    if sha256(source).hexdigest() != DIGESTS[name]:
        raise ValueError('Unexpected template ' + name)
    code = source.decode()
    for before, after in changes.items():
        if code.count(before) != 1:
            raise ValueError(before)
        code = code.replace(before, after)
    with (output / name).open('x') as f:
        f.write(code)


def generate(root, fathom, tables, gap):
    if not 4 <= gap <= 7:
        raise ValueError(gap)
    target = root / str(gap)
    target.mkdir()
    tools = target / 'src'
    tools.mkdir()
    adapt(tools, 'separated.c', {'col<6': f'col<{8-gap}', 'b=34+col': f'b={32+gap}+col'})
    adapt(tools, 'reprobe.rs', {
        'file < 6': f'file < {8-gap}',
        '[34, 34, 42, 42][group] + file': f'[32, 32, 40, 40][group] + file + {gap}',
    })
    adapt(tools, 'sample.py', {
        'file+(42 if layout in (2,3) else 34)': f'file+{gap}+(40 if layout in (2,3) else 32)',
        'separated-01': f'wide-{gap}-01',
    })
    (tools/'reprobe.c').write_bytes((BASE/'reprobe.c').read_bytes())
    for name in ('separated.sh', 'reprobe.sh'):
        adapt(tools, name, {
            'E="$PWD/engine-core/experiments/continuation"': 'E="$D/src"',
            '$E/../passers/syzygy.sha256': '$MANIFEST',
        })
        sub.run(['bash', tools/name, target, fathom, tables], check=True,
                env={**os.environ, 'MANIFEST': str(HERE.parent/'passers/syzygy.sha256')})
    for k in range(1, 4):
        with (target/f'{k}.bin').open('rb') as src, (target/f'{k}.recheck').open('x') as out:
            sub.run([target/'check/target/release/reprobe'], stdin=src, stdout=out,
                    env={**os.environ, 'SYZYGY_DIR': str(tables)}, check=True)


def assess(root, tables, control, candidate, gap):
    target = root / str(gap)
    with (target/'sample.json').open('x') as out:
        sub.run([sys.executable, target/'src/sample.py', target, tables, control, candidate],
                stdout=out, check=True, env={**os.environ,
                    'PYTHONPATH': os.pathsep.join((str(BASE), os.environ.get('PYTHONPATH','')))})
    sample = json.loads((target/'sample.json').read_text())
    if sample['exercises'] * 10 != sum(s['bytes'] for s in sample['shards']):
        raise ValueError('Unexpected record count')
    print(gap, sample['total'], sample['only_win'], sample['only_draw'], flush=True)


if __name__ == '__main__':
    action, gap, *args = sys.argv[1:]
    fn = {'generate': generate, 'assess': assess}[action]
    fn(*[Path(p).resolve() for p in args], int(gap))
