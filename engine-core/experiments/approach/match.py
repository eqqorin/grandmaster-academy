"""Run or audit the fixed king approach experiment with the common match runner."""
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent/'repetitions'))
from paired import BOOK, ROOT, digest, load, run

PLAN = '19bb1b387a9f5179f0e2f0d6537aa7c3ffb9478a81b0ccd0912d02eac98d5917'
SCHEDULE = [('approach-external', 104, 8, None, 150), ('approach-default', 112, 24, 12000, None)]


def validate(reference):
    if digest(HERE/'MATCH.md') != PLAN:
        raise ValueError('Plan')
    plan = (HERE/'MATCH.md').read_text()
    hashes = load(HERE/'screen.json')['engines']
    if len(set(hashes)) != 3 or hashes[2] != digest(reference):
        raise ValueError('Reference')
    checks = ['check.json', 'prepare.py', 'screen.json', 'sources.json',
              'reply-10000.json', 'reply-20000.json']
    if any(h not in plan for h in hashes + [digest(BOOK)] + [digest(HERE/p) for p in checks]):
        raise ValueError('Build, book or checks')
    for n in (10000, 20000):
        row = load(HERE/f'reply-{n}.json')
        if row['engines'] != hashes[:2] or row['checks'] != 1279 or row['nodes'] != n:
            raise ValueError('Screen')
    prior = []
    for folder in ('scouts', 'incursion', 'repetitions'):
        for m in load(ROOT/folder/'matches.json').values():
            if not m['complete'] or m['book'] != digest(BOOK):
                raise ValueError('Incomplete schedule')
            prior.extend(range(m['offset'], m['offset'] + m['opening_pairs']))
    if sorted(prior) != list(range(104)):
        raise ValueError('Opening use')
    return hashes


if __name__ == '__main__':
    run(validate, SCHEDULE, plan=PLAN, previous=ROOT/'repetitions/series.json',
        expected=(336, 0, 2, 334))
