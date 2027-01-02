"""Hold the queen sample apart from the initial rook results."""
from pathlib import Path
from common import HERE,digest,load,require
from holdout import report
from solutions import probe,check_searches
import sys,subprocess,json


def generate(d):
    d.mkdir()
    s=(HERE/'grid.rs').read_text()
    require(s.count('(1, R)')==1)
    (d/'grid.rs').write_text(s.replace('(1, R)','(1, Q)'))
    (d/'grid.sh').write_bytes((HERE/'grid.sh').read_bytes())
    subprocess.run(['bash',d/'grid.sh',d/'out'],check=True)
    v=report(d/'out/keys.txt',queen=True)
    with (d/'queen.json').open('x') as f:
        print(json.dumps(v,indent=2),file=f)
    print(v['exercises'],v['alternative_roots'],v['defenses'],v['piece'])


def audit(e):
    require(e['source']==digest(HERE/'guard.py'))
    builds=[load(HERE/'lock.json')['engines'][0],load(HERE/'boundary.json')['build'],e['guard']]
    require(len(set(builds))==3)
    first=[load(HERE/'solutions.json')[0],load(HERE/'boundary.json')['first'],e['first']]
    return {name:{'control_to_horizon':check_searches(rows[:2],flag,builds[:2]),
                  'horizon_to_guard':check_searches(rows[1:],flag,builds[1:])}
            for name,rows,flag in [('rook',first,False),('queen',e['queen'],'queen')]}


if __name__=='__main__':
    if sys.argv[1]=='--generate':
        generate(Path(sys.argv[2]))
    elif sys.argv[1]=='--labels':
        print(json.dumps(report(HERE/'queen.txt',queen=True),indent=2))
    elif sys.argv[1]=='--audit':
        print(json.dumps(audit(load(HERE/'searches.json')),indent=2))
    else:
        paths=list(map(Path,sys.argv[1:]))
        require(len(paths)==3)
        data=dict(guard=digest(paths[-1]),source=digest(HERE/'guard.py'),first=probe(paths[-1]),
                  queen=[probe(p,'queen') for p in paths])
        audit(data)
        print(json.dumps(data,separators=(',',':')))
