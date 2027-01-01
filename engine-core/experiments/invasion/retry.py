"""Revisit all seven reply cases with the original game and forecast histories."""
from pathlib import Path
import json,sys
D = Path(__file__).resolve().parent
OLD = D.parent/'pressure'
sys.path[:0] = [str(OLD), str(OLD/'replies')]
from fresh import positions, run, LEVELS
from common import load, digest, require
import fresh

fresh.ENGINES = load(D/'lock.json')['engines'][:2]
if __name__=='__main__':
    if sys.argv[1]=='--audit':
        v=load(D/'replies.json')
        require(v['engines']==fresh.ENGINES and len(v['rows'])==2 and v['inputs']==digest(OLD/'replies/raw.json'))
        answers=[]
        for (b,item),left,right in zip(positions(),*v['rows'],strict=True):
            moves=[]
            for probes in (left,right):
                for n,r in zip(LEVELS,probes,strict=True):fresh.check(b,r,n)
                moves.append([r['choice'] for r in probes])
            answers.append(dict(round=item['round'],ply=item['turn'],forecast=item['predicted'],
                                reference=item['alternative'],gap=item['deep'],choices=moves))
        print(json.dumps(answers,indent=2))
    else:
        v=run(list(map(Path,sys.argv[1:])))
        print(json.dumps(v,indent=2))
