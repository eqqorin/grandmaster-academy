"""Retest both pinned emergency policies on every exercise."""
import json
from pathlib import Path
import sys
from promotion import HERE,diagram,digest,require,load
BASE=HERE.parent/'firstpass'
sys.path.insert(0,str(BASE))
import answers


def evaluate(work,scanner):
    labels=load(BASE/'answers.json')
    tools=[scanner/n for n in ('scan','budget')]
    require(list(map(digest,tools))==[labels['scanner'],labels['driver']])
    return answers.scan(work/'promotion',work/'responses',*tools,
                        labels=HERE/'keys.json',decode=diagram)


if __name__=='__main__':
    require(sys.argv[1]=='--answers' and len(sys.argv)==4)
    print(json.dumps(evaluate(*map(Path,sys.argv[2:])),indent=2))
