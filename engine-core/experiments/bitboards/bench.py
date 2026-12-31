"""Alternate binary order and compare equivalent perft divides, including process startup."""
import argparse
import json
from pathlib import Path
from statistics import median
import resource

from divide import counts, POSITIONS


def child_time():
    usage = resource.getrusage(resource.RUSAGE_CHILDREN)
    return usage.ru_utime + usage.ru_stime


def measure(prior, candidate):
    for (name, depth, fen), expected in zip(POSITIONS[:2], (4865609, 4085603), strict=True):
        timings = [[], []]
        reference = None
        for i in range(8):
            for side in (i % 2, 1 - i % 2):
                start = child_time()
                values = counts([(prior, candidate)[side], str(depth - 1), fen])
                elapsed = child_time() - start
                if sum(values.values()) != expected or (reference and values != reference):
                    raise ValueError('Inconsistent root counts')
                reference = values
                if i > 0:
                    timings[side].append(round(elapsed * 1000, 3))
        yield dict(position=name, depth=depth - 1, nodes=expected, child_cpu_ms=timings,
                   median_million_nodes_per_cpu_second=[round(expected / median(t) / 1000, 3) for t in timings])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('prior', type=Path)
    parser.add_argument('candidate', type=Path)
    args = parser.parse_args()
    print(json.dumps(list(measure(args.prior.resolve(), args.candidate.resolve())), indent=2))
