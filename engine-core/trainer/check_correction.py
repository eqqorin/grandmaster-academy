"""Require the native probe to reproduce every pair of classical and learned scores."""
import argparse
import json
from pathlib import Path
import subprocess


def verify(probe, path):
    with path.open() as stream:
        rows = list(map(json.loads, stream))
    if not rows:
        raise ValueError("No scores to check")
    positions = "".join(fen + "\n" for fen, _, _ in rows)
    actual = subprocess.run([str(probe.resolve())], input=positions, text=True, check=True,
                            stdout=subprocess.PIPE).stdout.splitlines()
    if len(actual) != len(rows):
        raise ValueError("Wrong number of probe scores")
    for number, ((_, base, delta), line) in enumerate(zip(rows, actual), 1):
        if list(map(int, line.split())) != [base, delta] or abs(delta) > 112:
            raise ValueError(f"Score mismatch on position {number}")
    return len(rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("probe", type=Path)
    parser.add_argument("parity", type=Path)
    args = parser.parse_args()
    print(verify(args.probe, args.parity), "score pairs verified")
