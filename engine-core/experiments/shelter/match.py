"""Run or audit the fixed central shelter experiment with the common match runner."""
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent/'repetitions'))
from paired import BOOK, ROOT, digest, load, run

PLAN = 'bdedb0ec187ebf9f60bc7281b8c9fa4cba699b7fa68338d82d552464d8cf34c0'
SCHEDULE = [('shelter-external', 136, 8, None, 150), ('shelter-default', 144, 24, 12000, None)]


def validate(reference):
    if digest(HERE/'MATCH.md') != PLAN:
        raise ValueError('Plan')
    plan = (HERE/'MATCH.md').read_text()
    hashes = load(HERE/'screen.json')['engines']
    if len(set(hashes)) != 3 or hashes[2] != digest(reference):
        raise ValueError('Reference')
    checks = ['check.json', 'build.sh', 'review.py', 'review.json', 'retry.py', 'responses.json',
              'screen.json', 'verify.py', 'retest-10000.json', 'retest-20000.json', 'parity.txt']
    if any(h not in plan for h in hashes + [digest(BOOK)] + [digest(HERE/p) for p in checks]):
        raise ValueError('Build, book or checks')
    for n in (10000, 20000):
        row = load(HERE/f'retest-{n}.json')
        if row['engines'] != hashes[:2] or row['checks'] != 1279 or row['nodes'] != n:
            raise ValueError('Screen')
    prior = []
    for folder in ('scouts', 'incursion', 'repetitions', 'approach'):
        for m in load(ROOT/folder/'matches.json').values():
            if not m['complete'] or m['book'] != digest(BOOK):
                raise ValueError('Incomplete schedule')
            prior.extend(range(m['offset'], m['offset'] + m['opening_pairs']))
    if sorted(prior) != list(range(136)):
        raise ValueError('Opening use')
    return hashes


if __name__ == '__main__':
    run(validate, SCHEDULE, plan=PLAN, previous=ROOT/'approach/series.json',
        expected=(352, 0, 2, 350))
