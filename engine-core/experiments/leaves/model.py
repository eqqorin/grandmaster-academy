"""Robust regression on fixed principal variations, with an integer validation lock."""
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
import numpy as np
from traces import HERE, require, save, digest, load


def truncate(x):
    return np.sign(x) * (np.abs(x) // 24)


def predict(m, change):
    mg, eg = (m[:, 7:] @ change + m[:, 5:7]).T
    score = truncate(mg * m[:, 4] + eg * (24 - m[:, 4]))
    return ((score + m[:, 2] - m[:, 3]) * m[:, 1]).reshape(-1, 2)


def quantize(seed, d, gain):
    caps = np.full_like(seed, 8)
    caps[14:18] = caps[23:28] = 2
    w = seed + np.clip(np.rint(d * gain).astype(np.int64), -caps, caps)
    return np.where(w * seed > 0, w, 0)


def huber(e):
    a = np.abs(e.astype(np.float64))
    return np.where(a <= 80, 0.5 * a * a, 80. * (a - 40))


def loss(e):
    return huber(e).sum(axis=1) + 2 * huber(e[:, 0] - e[:, 1])


def design(m, y):
    phase = np.column_stack((m[:, 4], 24 - m[:, 4]))
    x = (m[:, 7:, None] * phase[:, None, :] * m[:, 1, None, None]).reshape(len(m), -1) / 24.
    r = y.ravel() - m[:, 0]
    return (np.vstack((x, x[0::2] - x[1::2])),
            np.r_[r, r[0::2] - r[1::2]],
            np.r_[np.ones(len(m)), np.full(len(y), 2.)])


def solve(x, y, scale, ridge):
    vec = np.zeros(x.shape[1])
    for _ in range(6):
        w = scale * 80 / np.maximum(80, np.abs(x @ vec - y))
        wx = x.T * w
        vec = np.linalg.solve(wx @ x + ridge * np.eye(len(vec)), wx @ y)
    return vec.reshape(-1, 2)


def read(work, splits):
    path = work/'retained.jsonl'
    require(digest(path) == load(HERE/'sample.json')['retained'])
    rows = [row for row in map(json.loads, path.read_text().splitlines()) if row[1] in splits]
    m = np.array([[v[0], v[1], *v[4:]] for row in rows for v in row[5]], dtype=np.int64)
    y = np.array([row[4] for row in rows], dtype=np.int64)
    require(m.shape == (len(rows) * 2, 35))
    require(np.array_equal(predict(m, np.zeros((28, 2), dtype=np.int64)).ravel(), m[:, 0]))
    return rows, m, y


def seed_weights(work):
    data = subprocess.check_output([work/'parent-probe', 'weights'], text=True)
    w = np.loadtxt(io.StringIO(data), dtype=np.int64)
    require(w.shape == (28, 2))
    return w


def source(seed, weights):
    changes = ''.join(f'    copy.weights[PASSED + {j}] = Weight::new({a}, {b});\n'
                      for j, (a, b) in enumerate(weights) if not np.array_equal(seed[j], weights[j]))
    return ('// Only active in the isolated search experiment.\n'
            'pub const PAIR_PARAMS: EvalParams = {\n    let mut copy = seed();\n' +
            changes.replace('PASSED + 0]', 'PASSED]') + '    copy\n};\n')


def select(work):
    w = seed_weights(work)
    _, train, y = read(work, ['train'])
    _, valid, target = read(work, ['validation'])
    args = design(train, y)
    fits = []
    for ridge in (64, 512, 4096):
        d = solve(*args, ridge)
        for gain in (0.5, 1.0):
            trial = quantize(w, d, gain)
            score = loss(predict(valid, trial - w) - target)
            fits.append((float(score.mean()), gain, -ridge, trial))
    best, gain, neg_ridge, winner = min(fits, key=lambda v: v[:3])
    text = source(w, winner)
    path = HERE/'weights.rs'
    if path.exists():
        require(path.read_text() == text)
    else:
        with path.open('x') as stream:
            stream.write(text)
    lock = dict(plan=digest(HERE/'PLAN.md'), sample=digest(HERE/'sample.json'),
                model=digest(HERE/'model.py'), trace=digest(HERE/'traces.py'),
                parent=float(loss(valid[:, 0].reshape(-1, 2) - target).mean()),
                grid=[dict(loss=s, gain=g, ridge=-r) for s, g, r, _ in fits],
                validation=best, gain=gain, ridge=-neg_ridge, weights=digest(path),
                changed_terms=int(np.count_nonzero((winner != w).any(axis=1))),
                seed=w.tolist(), selected=winner.tolist())
    require(lock['weights'] == hashlib.sha256(text.encode()).hexdigest())
    save(HERE/'selection.json', lock)
    print(lock['grid'], lock['parent'], lock['changed_terms'])


if __name__ == '__main__':
    select(Path(sys.argv[1]))
