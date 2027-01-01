"""Compare every held-out integer prediction with compiled code, then measure error."""
import json
from pathlib import Path
import subprocess
import sys
import chess.syzygy
import numpy as np

from materialize import digest, require, HERE
from train import inputs


def fen(row, flip=0):
    _, _, p, k, g, r, side = map(int, row[:7])
    pieces = 'PKkr' if flip < 8 else 'pkKR'
    board = ['1'] * 64
    for sq, piece in zip([p, k, g, r], pieces, strict=True):
        board[sq ^ flip ^ 56] = piece
    # Emit standard compressed FEN.
    s = '/'.join(''.join(board[i:i+8]) for i in range(0, 64, 8))
    for size in range(8, 1, -1):
        s = s.replace('1' * size, str(size))
    return s + ' ' + 'wb'[side ^ int(flip >= 8)] + ' - - 0 1'


def run(exe, text):
    raw = subprocess.check_output([exe.resolve()], input=text, text=True)
    scores = np.fromstring(raw, dtype=np.int32, sep=' ').reshape(-1, 2)
    require(np.all(scores[:, 1] == 0))
    return scores[:, 0]


def validate(work, parent, trial, tables):
    data = json.loads((HERE / 'training.json').read_text())
    rows, groups = inputs(work)
    file = work / 'prediction.bin'
    require(data['predictions'] == digest(file))
    predictions = np.fromfile(file, dtype='<i2')
    require(len(predictions) == len(rows))
    # Independent python-chess validation for a systematic sample of all folds.
    verified = 0
    with chess.syzygy.open_tablebase(str(tables.resolve())) as tb:
        for row in rows[::1009]:
            for flip in (0, 7, 56, 63):
                b = chess.Board(fen(row, flip))
                require(b.is_valid() and not b.is_check())
                wdl = tb.probe_wdl(b)
                rook_score = wdl if row[6] else -wdl
                require(rook_score == 2 * (int(row[1]) - 1))
                verified += 1
    report = dict(parent=digest(parent), trial=digest(trial), independent_samples=verified)
    for label, fold in [('validation', 1), ('test', 0)]:
        use = rows[:, 0] == fold
        selected = rows[use]
        sign = np.where(selected[:, 6] == 1, 1, -1)
        expected = predictions[use] * sign
        target = (selected[:, 1].astype(int) - 1) * 440 * sign
        text = ''.join(fen(row) + '\n' for row in selected)
        base = run(parent, text)
        new = run(trial, text)
        require(len(base) == len(selected) and len(new) == len(base))
        require(np.array_equal(new, np.trunc((base + 3 * expected) / 4)))
        metrics = {}
        for title, mask in [('all', use[use]), ('draws', target == 0), ('decisive', target != 0)]:
            old = abs(target[mask] - base[mask])
            actual = abs(target[mask] - new[mask])
            metrics[title] = dict(positions=len(old), parent_mae=float(old.mean()),
                                  trial_mae=float(actual.mean()), lower=int((actual < old).sum()),
                                  higher=int((actual > old).sum()))
        report[label] = dict(groups=len(np.unique(groups[use])), exact=len(new), errors=metrics)
    # This is a regression, separate from the aggregate holdout.
    position = '8/8/KP6/8/8/8/4r1k1/8 b - - 2 5\n'
    report['regression'] = [int(run(exe, position)[0]) for exe in (parent, trial)]
    return report


if __name__ == '__main__':
    print(json.dumps(validate(*map(Path, sys.argv[1:])), indent=2))
