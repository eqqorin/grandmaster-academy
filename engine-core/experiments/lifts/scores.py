"""Evaluate fixed screens and select exactly one trial using the recorded rule."""
from pathlib import Path
import json
import sys

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(Path('engine-core/experiments/shelter').resolve()))
from review import digest


def load(path):
    return json.loads(path.read_text())


def score(folder):
    names=['default','shelter','order','value','combined']
    results={}
    ranking=[]
    prior=Path('engine-core/experiments/shelter')
    source=load(prior/'screen.json')
    seen=set()
    for idx,name in enumerate(names):
        row=load(folder/f'bench-{name}.json')
        probe=load(folder/f'{name}.json')
        if (row['puzzles']!=digest(Path('assets/problems.json'))
                or row['diagrams']!=digest(HERE/'diagrams.json')
                or row['extras']!=digest(HERE/'defenders.json') or row['engine'] in seen
                or probe['engine']!=row['engine']
                or probe['source']!=digest(prior/'retest-10000.json')):
            raise ValueError('Changed inputs')
        seen.add(row['engine'])
        if idx<2 and source['engines'][idx]!=row['engine']:
            raise ValueError('Changed parent')
        exact=[]
        for group in probe['cases']:
            exact.append([x['choice'] for x in group['choices']])
        sacrifice=all(m=='Qxg6+' for m in exact[0][1:3])
        correct=[]
        delta=[]
        drills=[]
        for n in (10000,20000):
            s=row['benchmark'][str(n)]
            correct.append(s['solved'])
            if len(s['missed'])+s['solved']!=1279:
                raise ValueError('Coverage')
            if idx<2 and load(prior/f'retest-{n}.json')['scores'][idx]!=s['solved']:
                raise ValueError('Different baseline')
            if s['missed'].get('06O8q','Qxg6+')!=exact[0][1 if n==10000 else 2]:
                raise ValueError('Regression changed')
            old=set(load(folder/'bench-default.json')['benchmark'][str(n)]['missed'])
            new=set(s['missed'])
            delta.append(dict(gained=sorted(old-new),lost=sorted(new-old)))
        for n in ('500','4000'):
            d=row['drills'][n]
            if d['correct']+len(d['misses'])!=80:
                raise ValueError('Missing exercises')
            drills.append(d['correct'])
        results[name]=dict(binary=row['engine'],sacrifice=sacrifice,correct=correct,drills=drills,changes=delta,
                           queen=exact[0],lift=exact[2])
        if idx>1:
            ranking.append((sacrifice,sum(correct),correct[1],-idx,name))
    return dict(selected=max(ranking)[-1],scores=results)


if __name__=='__main__':
    print(json.dumps(score(Path(sys.argv[1])),indent=2))
