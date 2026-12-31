"""Independently recheck Fathom's outcomes and select a disjoint search sample."""
from collections import Counter
from hashlib import sha256
from heapq import nsmallest
import json
from pathlib import Path
import sys

import chess.syzygy
from score import diagram, digest, KEYS, ROOT


def mirror(row):
    k, g, f, w, b, u, s, n = row
    return bytes((k, (1, 0, 2)[g], 6-f, w ^ 7, b ^ 7, u ^ 7, s ^ 7, n))


def compare(tb, row, label):
    board, key = diagram(row)
    root = tb.probe_wdl(board) + 2
    choices = {}
    for move in list(board.legal_moves):
        board.push(move)
        choices[move.uci()] = 2 - tb.probe_wdl(board)
        board.pop()
    result = bytes((len(choices), root, choices[key.uci()], sum(v > 2 for v in choices.values()),
                    sum(v in (1, 3) for v in choices.values())))
    if result != label or root != max(choices.values()):
        raise ValueError((board.fen(), key, label, result))
    return board.fen(), choices


def read(directory, wanted):
    native = json.loads((ROOT / 'native.json').read_text())
    exclude = wanted | {mirror(r) for r in wanted}
    labels, selected, files, groups = {}, [], [], {}
    for kind, quota in enumerate((384, 384, 256), 1):
        raw, values = [(directory / f'{kind}.{ext}').read_bytes() for ext in ('bin', 'wdl')]
        size = sum(g[1] for g in native[kind-1])
        if len(raw) != 8*size or len(values) != 5*size:
            raise ValueError('File size mismatch')
        files.append(dict(kind=kind, diagrams=sha256(raw).hexdigest(), outcomes=sha256(values).hexdigest()))
        offset = 0
        eligible = []
        for group, (_, count, _) in enumerate(native[kind-1]):
            total = Counter()
            for i in range(offset, offset+count):
                row = raw[8*i:8*i+8]
                label = values[5*i:5*i+5]
                legal, root, key, wins, conditional = label
                if (row[0] != kind or row[1] != group or not 1 <= legal <= 12 or
                        wins > legal or conditional or root not in (2, 4) or key not in (2, 4)
                        or (wins > 0) != (root == 4) or key > root):
                    raise ValueError((row, label))
                total['positions'] += 1
                total['moves'] += legal
                outcome = ('drawn' if root == 2 else 'key_draws' if key == 2 else
                           'only_win' if wins == 1 else 'other_wins')
                total[outcome] += 1
                if row in wanted:
                    labels[row] = label
                if outcome == 'only_win' and row not in exclude and row < mirror(row):
                    eligible.append((sha256(b'passer-only-win-1' + row).digest(), row, label))
            groups[' nbr'[kind] + str(group)] = total
            offset += count
        if len(eligible) < quota:
            raise ValueError('Insufficient sole winners')
        for _, row, label in nsmallest(quota, eligible):
            labels[row] = label
            selected.append(row)
    if set(labels) != wanted | set(selected) or len(labels) != len(wanted)+1024:
        raise ValueError('Missing or repeated sample')
    return files, groups, selected, labels


def run(directory):
    tables = directory / 'syzygy'
    for line in (ROOT / 'syzygy.sha256').read_text().splitlines():
        expected, name = line.split()
        if digest(tables / name) != expected:
            raise ValueError(name)
    sample = list(map(bytes, json.loads((directory / 'keys.json').read_text())))
    original = json.loads((directory / 'promotions.json').read_text())
    if (len(set(sample)) != 2304 or sha256(b''.join(sample)).hexdigest() != KEYS or
            original['sample'] != KEYS):
        raise ValueError('Original sample mismatch')
    files, groups, selected, labels = read(directory, set(sample))
    with chess.syzygy.open_tablebase(str(tables)) as tb:
        outcomes = dict(compare(tb, row, data) for row, data in labels.items())
    if len(outcomes) != len(labels):
        raise ValueError('Repeated position')
    flips = []
    for trial in original['trials']:
        changed = Counter()
        for case in trial['changes']:
            values = outcomes[case['fen']]
            a, b = [values[record['move']] for record in case['searches']]
            changed[f'{a} to {b}'] += 1
        flips.append(dict(nodes=trial['nodes'], changes=changed))
    with (directory / 'only.bin').open('wb') as out:
        out.write(b''.join(selected))
    return dict(files=files, groups=groups, totals=sum(groups.values(), Counter()),
                labels_checked=len(labels), moves_checked=sum(d[0] for d in labels.values()),
                key_agreement_flips=flips, additional_sample=sha256(b''.join(selected)).hexdigest())


if __name__ == '__main__':
    print(json.dumps(run(Path(sys.argv[1])), indent=2))
