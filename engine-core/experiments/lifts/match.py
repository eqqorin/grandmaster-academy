"""Validate the pinned rook study and run its development schedule or its audit."""
from pathlib import Path
import sys

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'repetitions'))
from paired import BOOK, ROOT, digest, load, run
from scores import score

PLAN='a976e445356853fc7dbb610d7bf5d9c221fa036a7a3624df33933eb45b7e1dda'
SCHEDULE=[('lift-external',168,8,None,150),('lift-default',176,24,12000,None)]


def validate(reference):
    if digest(HERE/'MATCH.md')!=PLAN:
        raise ValueError('Changed schedule')
    plan=(HERE/'MATCH.md').read_text()
    info=load(HERE/'screen.json')
    ids=info['engines']
    if len(set(ids))!=3 or ids[-1]!=digest(reference):
        raise ValueError('Changed reference')
    if any(h not in plan for h in ids+[digest(BOOK),digest(HERE/'screen.json')]):
        raise ValueError('Unpinned players or inputs')
    for name,expected in info['sources'].items():
        if digest(HERE/name)!=expected:
            raise ValueError(name)
    result=score(HERE)
    if result!=load(HERE/'comparison.json') or result['selected']!=info['selected']:
        raise ValueError('Unexpected trial')
    players=result['scores']
    if [players[key]['binary'] for key in ('default',info['selected'])]!=ids[:2]:
        raise ValueError('Unexpected binary')
    prior=[]
    for folder in ('scouts','incursion','repetitions','approach','shelter'):
        for m in load(ROOT/folder/'matches.json').values():
            if not m['complete'] or m['book']!=digest(BOOK):
                raise ValueError('Earlier match')
            prior.extend(range(m['offset'],m['offset']+m['opening_pairs']))
    if sorted(prior)!=list(range(168)):
        raise ValueError('Earlier opening use')
    return ids


if __name__=='__main__':
    run(validate,SCHEDULE,plan=PLAN,previous=ROOT/'shelter/series.json',expected=(368,0,2,366))
