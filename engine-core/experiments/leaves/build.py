"""Install an offline tracer or the locked parameter file in an isolated build."""
from pathlib import Path
import json
import hashlib
import shutil
import sys

here = Path(__file__).resolve().parent
mode, work = sys.argv[1:]
src = Path(work) / 'trial/src'
target = src / 'pair_params.rs'
if target.read_text() != 'pub const PAIR_PARAMS: EvalParams = seed();\n':
    raise ValueError('expected unmodified seed')
if mode == 'probe':
    if (src / 'bin/leaf_probe.rs').exists() or 'struct LeafProbe' in (src / 'search.rs').read_text():
        raise ValueError('probe already installed')
    with (src / 'search.rs').open('a') as file:
        file.write((here / 'probe.rs').read_text())
    shutil.copyfile(here / 'leaf_probe.rs', src / 'bin/leaf_probe.rs')
elif mode == 'apply':
    source = (here / 'weights.rs').read_bytes()
    lock = json.loads((here / 'selection.json').read_text())
    if hashlib.sha256(source).hexdigest() != lock['weights']:
        raise ValueError('selection mismatch')
    target.write_bytes(source)
else:
    raise ValueError('unknown operation')
