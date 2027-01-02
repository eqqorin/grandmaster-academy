"""Revalue changed answers, including mistakes. These are diagnostics, outside selection."""
from collections import defaultdict
from pathlib import Path
import json
import sys
import chess.engine
from rank import HERE, LIFTS, LABELS, QUIZZES, benchmark, load, require, digest
from decisions import cases, check, configure, search


def changes(folder):
    tests={label:benchmark((LIFTS if label in LABELS[:2] else folder)/f'bench-{label}.json')[0]
           for label in LABELS}
    totals={name:sum(row['solved'] for row in tests[name]['benchmark'].values()) for name in LABELS[2:]}
    best=max(totals,key=totals.get)
    require(list(totals.values()).count(totals[best])==1)
    data={row[0]:row for row in load(QUIZZES)}
    diff=defaultdict(list)
    for label in LABELS[:2]:
        for n in ('10000','20000'):
            left,right=[tests[l]['benchmark'][n]['missed'] for l in (label,best)]
            for key in sorted(set(left)^set(right)):
                _,fen,line,_,theme=data[key]
                b=chess.Board(fen)
                solution=b.san(b.parse_uci(line[0]))
                diff[(key,fen,theme,solution,left.get(key,solution),right.get(key,solution))].append([label,int(n)])
    return best,diff


def plans(folder):
    selected,diff=changes(folder)
    for (key,fen,theme,solution,old,new),groups in sorted(diff.items()):
        yield chess.Board(fen),dict(id=key,fen=fen,theme=theme,solution=solution,previous=old,trial=new,groups=groups)


def run(folder,ref):
    selected,_=changes(folder)
    m=load(LIFTS/'matches.json')['lift-external']
    require(digest(ref)==m['hashes'][1])
    lines=[]
    seen={}
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=120) as sf:
        require(configure(sf,True)==m['reference'])
        for board,item in plans(folder):
            answers=[]
            for name in ('previous','trial'):
                key=(item['fen'],item[name])
                if key not in seen:
                    seen[key]=search(sf,board,240000,item[name])
                answers.append(seen[key])
            lines.append(dict(test=item,lines=answers))
    return dict(selected=selected,reference=digest(ref),records=lines)


def audit(folder,report):
    selected,_=changes(folder)
    require(report['selected']==selected and report['reference']==load(LIFTS/'screen.json')['engines'][2])
    seen={}
    summary={}
    for (b,case),row in zip(plans(folder),report['records'],strict=True):
        require(row['test']==case)
        for key,line in zip(('previous','trial'),row['lines'],strict=True):
            check(b,line,240000)
            require(case[key]==line['choice'])
            require(seen.setdefault((case['fen'],case[key]),line)==line)
        a,c=row['lines']
        for label,nodes in case['groups']:
            name=f'{label}-{nodes}'
            tally=summary.setdefault(name,dict(reference_agrees=0,gained=0,lost=0,tied=0))
            delta=c['score']-a['score']
            tally['reference_agrees']+=int(delta!=0 and (delta>0)==(case['trial']==case['solution']))
            tally['gained' if delta>0 else 'lost' if delta<0 else 'tied']+=1
    return dict(searches=len(seen),comparisons=len(report['records']),results=summary)


if __name__=='__main__':
    folder=Path(sys.argv[1])
    if sys.argv[2]=='--audit':
        report=audit(folder,load(folder/'costs.json'))
    else:
        report=run(folder,Path(sys.argv[2]))
        audit(folder,report)
    print(json.dumps(report,indent=2))
