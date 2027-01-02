"""Fit a bounded positional adjustment to engine-only, opening-grouped labels."""
import argparse
import json
from pathlib import Path
import subprocess

import numpy as np


def tapered(terms, phase):
    return np.concatenate((terms * phase[:, None], terms * (24 - phase[:, None])), axis=1)


def fit(features, base, truth, ridge):
    # Approximate the error in expected score at the midpoint. Reweight
    # large residuals to reduce the influence of missed tactics.
    z = np.log(10) / 400 * np.clip((base + truth) / 2, -700, 700)
    importance = (4 / (np.exp(z) + np.exp(-z) + 2)) ** 2
    x = features / 24
    w = np.zeros(x.shape[1])
    for _ in range(8):
        residual = truth - base - x @ w
        weights = importance * np.minimum(1, 120 / np.maximum(np.abs(residual), 1))
        xt = x.T * weights
        w = np.linalg.solve(xt @ x + ridge * np.eye(len(w)), xt @ (truth - base))
    return np.rint(w).clip(-24, 24).astype(np.int64)


def loss(scores, truth):
    def probability(cp):
        return 1 / (1 + np.power(10., -cp / 400))
    return float(np.mean((probability(scores) - probability(truth)) ** 2))


def data(path, probe):
    with path.open() as stream:
        header, *rows, footer = map(json.loads, stream)
    if not footer.get("complete"):
        raise ValueError("Incomplete labels")
    parts, groups, fens, scores = zip(*rows)
    if any(part != ("test" if group % 10 == 0 else "valid" if group % 10 == 1 else "train")
           or not 0 <= group < len(header["openings"]) for part, group in zip(parts, groups)):
        raise ValueError("Unexpected partition")
    if any(parts.count(k) != footer["counts"][k] for k in ("train", "valid", "test")):
        raise ValueError("Incomplete partitions")
    process = subprocess.run([str(probe.resolve()), "--pressure"], input="\n".join(fens)+"\n",
                             text=True, stdout=subprocess.PIPE, check=True)
    features = np.array([list(map(int, s.split())) for s in process.stdout.splitlines()])
    if features.shape != (len(scores), 10):
        raise ValueError("Unexpected probe output")
    base, phase = features[:, 0], features[:, 1]
    truth = np.array([cp if " w " in fen else -cp for fen, cp in zip(fens, scores)])
    design = tapered(features[:, 2:], phase)
    design[np.abs(base) > 700] = 0
    return np.array(parts), base, truth, design


def train(path, probe):
    parts, base, truth, x = data(path, probe)
    train, valid, test = (parts == k for k in ("train", "valid", "test"))
    options = {}
    for ridge in (25, 100, 400, 1600, 6400):
        weights = fit(x[train], base[train], truth[train], ridge)
        pred = base + np.trunc(x @ weights / 24).clip(-90, 90)
        score = loss(pred[valid], truth[valid])
        print(ridge, round(score, 7), weights.tolist())
        options[ridge] = (score, weights, pred)
    best = min(options, key=lambda i: options[i][0])
    score, weights, pred = options[best]
    print("validation base", round(loss(base[valid], truth[valid]), 7), "selected", best)
    print("test base", round(loss(base[test], truth[test]), 7), "test", round(loss(pred[test], truth[test]), 7))
    print([list(map(int, pair)) for pair in zip(*np.split(weights, 2))])


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--input", type=Path, required=True)
    p.add_argument("--probe", type=Path, required=True)
    args = p.parse_args()
    train(args.input, args.probe)
