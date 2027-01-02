"""Replay the locked model's original endpoints and freshly searched principal lines."""
from pathlib import Path
import subprocess
import sys
import numpy as np
from model import source, read, loss, predict, seed_weights
from traces import HERE, digest, load, require, save, trace, verify


def metrics(y, scores):
    residual = scores - y
    delta = y[:, 1] - y[:, 0]
    clear = np.abs(delta) >= 30
    pick = np.sign(scores[:, 1] - scores[:, 0])
    agreement = (1 + np.sign(delta) * pick) / 2
    return dict(loss=float(loss(residual).mean()), mean_abs_cp=float(np.mean(np.abs(residual))),
                mean_abs_gap_cp=float(np.mean(np.abs(residual[:, 1] - residual[:, 0]))),
                clear=int(clear.sum()), ties=int(sum(clear & (pick == 0))),
                agreement=float(np.mean(agreement[clear])))


def bootstrap(groups, y, old, new):
    _, ids = np.unique(groups, return_inverse=True)
    n = int(max(ids)) + 1
    rng = np.random.default_rng(93217)
    samples = rng.integers(0, n, (10000, n))

    def compare(values, mask):
        sums = np.bincount(ids[mask], weights=values[mask], minlength=n)
        counts = np.bincount(ids[mask], minlength=n)
        ratios = sums[samples].sum(axis=1) / counts[samples].sum(axis=1)
        return dict(change=float(values[mask].mean()),
                    interval=np.quantile(ratios, [0.025, 0.975]).tolist())

    def picks(s):
        return np.sign(s[:, 1] - s[:, 0])

    difference = (picks(new) - picks(old)) * picks(y) / 2
    return dict(groups=n, resamples=10000, seed=93217,
                loss=compare(loss(new-y) - loss(old-y), np.ones(len(ids), dtype=bool)),
                agreement=compare(difference, np.abs(y[:, 1] - y[:, 0]) >= 30))


def evaluate(work):
    lock = load(HERE/'selection.json')
    for tag, filename in [('model','model.py'), ('plan','PLAN.md'), ('trace','traces.py'),
                          ('sample','sample.json'), ('weights','weights.rs')]:
        require(lock[tag] == digest(HERE/filename))
    seed, new = np.array(lock['seed']), np.array(lock['selected'])
    require(np.array_equal(seed_weights(work), seed))
    require(source(seed, new) == (work/'trial/src/pair_params.rs').read_text())
    rows, matrix, y = read(work, ['train','validation','test'])
    candidate = work/'trial/target/release/leaf_probe'
    frozen = predict(matrix, new-seed)
    endpoints = ''.join(v[3]+'\n' for row in rows for v in row[5])
    raw = subprocess.check_output([candidate, 'value'], text=True, input=endpoints)
    signed = np.array(list(map(int, raw.splitlines()))) * matrix[:, 1]
    require(np.array_equal(frozen.ravel(), signed))
    print('Integer predictions reproduced in Rust', len(signed), flush=True)
    fens = [fen for row in rows for fen in row[3]]
    lines = trace(candidate, fens, work/'candidate.tsv')
    checked = []
    for fen, line in zip(fens, lines, strict=True):
        item, reason = verify(fen, line)
        require(item is not None)
        checked.append((item[0], item[2], reason))
    fresh = np.array([r[0] for r in checked]).reshape(-1, 2)
    different = np.array([r[1] for r in checked]) != np.array([v[2] for row in rows for v in row[5]])
    roles = np.array([row[1] for row in rows])
    groups = np.array([row[2] for row in rows])
    old = matrix[:, 0].reshape(-1, 2)
    result = dict(selection=digest(HERE/'selection.json'), checked=len(signed),
                  child_nodes=sum(int(r.split('\t')[1]) for r in lines),
                  child_traces=digest(work/'candidate.tsv'), probe=digest(candidate),
                  nonstatic_new_lines=sum(bool(r[2]) for r in checked), by_split={})
    for role in ('train','validation','test'):
        use = roles == role
        result['by_split'][role] = dict(pairs=int(use.sum()),
            changed_lines=int(different.reshape(-1, 2)[use].sum()),
            changed_ranking=int(sum(np.sign(np.diff(old[use], axis=1).ravel()) !=
                                    np.sign(np.diff(fresh[use], axis=1).ravel()))),
            parent=metrics(y[use],old[use]), frozen=metrics(y[use],frozen[use]),
            searched=metrics(y[use],fresh[use]))
    require(result['by_split']['validation']['frozen']['loss'] == lock['validation'])
    test = roles == 'test'
    result['test_intervals'] = bootstrap(groups[test], y[test], old[test], fresh[test])
    save(HERE/'assessment.json', result)
    print(result['by_split']['test'], result['test_intervals'])


if __name__ == '__main__':
    evaluate(Path(sys.argv[1]))
