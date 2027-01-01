"""Apply exactly the same score and legal line checks to both groups."""
from common import HERE,digest,load,require
from solutions import probe,check_searches
from pathlib import Path
import sys,json


def run(old,new):
    require(digest(old)==load(HERE/'lock.json')['engines'][0])
    return dict(build=digest(new),source=digest(HERE/'horizon.py'),
                first=probe(new),second=[probe(path,True) for path in [old,new]])


def audit(evidence):
    require(evidence['source']==digest(HERE/'horizon.py'))
    expected=[load(HERE/'lock.json')['engines'][0],evidence['build']]
    require(len(set(expected))==2)
    old=load(HERE/'solutions.json')[0]
    return dict(first=check_searches([old,evidence['first']],False,expected),
                second=check_searches(evidence['second'],True,expected))


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(audit(load(HERE/'boundary.json')),indent=2))
    else:
        x=run(*map(Path,sys.argv[1:]))
        audit(x)
        print(json.dumps(x,separators=(',',':')))
