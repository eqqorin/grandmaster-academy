"""Verify the actual two release configurations against their previous controls."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine
from roots import HERE, board, eligible
from evaluate import configure, digest, result, compare, tactic


def read(name):
    return json.loads((HERE / (name + '.json')).read_text())


def opening(b):
    return bool(b.castling_rights and b.occupied.bit_count() >= 26
                and all(b.pieces(chess.QUEEN, c) and len(b.pieces(chess.ROOK, c)) == 2
                        for c in chess.COLORS))


def active(b):
    return opening(b) and eligible(b)


def run(previous, current, old_opening, new_opening):
    independent = read('independent')
    normal, combined = read('target'), read('combined')
    if [digest(previous), digest(old_opening)] != [normal['sha256'][0], combined['sha256'][0]]:
        raise ValueError('Different controls. Regenerate the baseline reports first.')
    rows = []
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p), timeout=120))
                   for p in (current, new_opening, old_opening)]
        for engine in engines:
            configure(engine)
        probe = tactic(engines)
        for name in ('sweep', 'iterations'):
            for step, a, b in zip(probe[name], normal[name], combined[name], strict=True):
                if step['default'] != a['default'] or step['trial'] != b['trial']:
                    raise ValueError('Changed tactical result', step)
        for source, expected in zip(read('positions'), independent['records'], strict=True):
            b = board(source)
            a, c = [result(e, b, 10000) for e in engines[:2]]
            if a != expected['default'] or (not opening(b) and c != a):
                raise ValueError('Changed decision outside the trial', source)
            r = dict(default=a, trial=c)
            if opening(b):
                r['previous_opening'] = result(engines[2], b, 10000)
            rows.append(r)
    data = dict(probe=probe, histories=rows)
    for label, paths in [('default', [previous, current]), ('opening', [old_opening, new_opening])]:
        row = compare(paths, 10000, selector=active, subset='active')
        print(label, row, flush=True)
        if row['active']['count'] + row['other']['count'] != 1279 or row['other']['signatures_changed']:
            raise ValueError('Sample or isolation mismatch')
        if label == 'default' and row['active']['signatures_changed']:
            raise ValueError('The default search changed')
        if label == 'opening' and (row['active']['gained'] != ['02nDq'] or row['active']['lost']):
            raise ValueError('Unexpected puzzle results')
        data[label] = row
    (HERE / 'final.json').write_text(json.dumps(data, indent=2) + '\n')


if __name__ == '__main__':
    run(*(Path(p).resolve() for p in sys.argv[1:]))
