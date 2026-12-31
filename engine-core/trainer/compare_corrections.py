"""Compare two Rust residual probes on the additional held-out opening groups."""
from argparse import ArgumentParser
from collections import defaultdict
import json
import math
from pathlib import Path
import subprocess

from label_games import partition


def predictions(probe, fens):
    out = subprocess.run([str(probe.resolve())], input="\n".join(fens)+"\n",
                         text=True, stdout=subprocess.PIPE, check=True)
    results = [tuple(map(int, line.split())) for line in out.stdout.splitlines()]
    if len(results) != len(fens) or any(len(x) != 2 or abs(x[1]) > 112 for x in results):
        raise ValueError("Invalid correction output")
    return results


def adjusted(score, raw):
    return score + math.trunc(raw / 2) if abs(score) <= 700 else score


def probability(cp):
    return 1.0 / (1.0 + 10.0 ** (-cp/400.0))


def compare(path, before, after):
    with path.open() as stream:
        header = json.loads(next(stream))
        split = header["original_groups"]
        groups = {g for g in range(split, len(header["openings"])) if partition(g) == "test"}
        rows = []
        footer = None
        for line in stream:
            record = json.loads(line)
            if footer is not None:
                raise ValueError("Extra data")
            if isinstance(record, dict):
                footer = record
                continue
            part, group, fen, cp = record
            if part != partition(group):
                raise ValueError("Partition drift")
            if group in groups:
                rows.append((group, fen, cp if " w " in fen else -cp))
    if not footer or not footer.get("complete") or not rows or {g for g, _, _ in rows} != groups:
        raise ValueError("Incomplete evaluation groups")
    fens = [fen for _, fen, _ in rows]
    totals = defaultdict(lambda: [0., 0., 0., 0])
    for (group, _, truth), (base, old), (check, new) in zip(
            rows, predictions(before, fens), predictions(after, fens)):
        if base != check:
            raise ValueError("Different base evaluators")
        sample = totals[group]
        for i, value in enumerate([base, adjusted(base, old), adjusted(base, new)]):
            sample[i] += (probability(value)-probability(truth)) ** 2
        sample[3] += 1
    names = ("base", "old", "expanded")
    return dict(positions=len(rows), groups=len(totals),
                mse={name: sum(v[i] for v in totals.values())/len(rows) for i, name in enumerate(names)},
                groups_better_than_old=sum(v[2] < v[1] for v in totals.values()),
                per_group={g: dict(rows=n, base=a/n, old=b/n, expanded=c/n)
                           for g, (a, b, c, n) in sorted(totals.items())})


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    for name in ("input", "before", "after"):
        parser.add_argument("--"+name, type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(compare(args.input, args.before, args.after), indent=2))
