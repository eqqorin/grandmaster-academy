"""Check all moves and reconstruct the preregistered ranking from recorded decisions."""
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import sys

import chess
from keys import HERE, load, require, digest, group, diagram
from trials import LABELS, LIFTS
from decisions import cases, saving, check

QUIZZES=Path('assets/problems.json')


def benchmark(path):
    test=load(path)
    require(test['puzzles']==digest(QUIZZES))
    require(test['diagrams']==digest(LIFTS/'diagrams.json') and
            test['extras']==digest(LIFTS/'defenders.json'))
    seen=set()
    targets={}
    for tag,fen,line,_,theme in load(QUIZZES):
        if theme=='mateIn1' or fen in seen:
            continue
        seen.add(fen)
        targets[tag]=(fen,line[0])
    require(len(seen)==len(targets)==1279)
    labels=[]
    for n in ('10000','20000'):
        budget=test['benchmark'][n]
        wrong=budget['missed']
        require(budget['solved']==1279-len(wrong))
        for tag,san in wrong.items():
            fen,answer=targets[tag]
            require(chess.Board(fen).parse_san(san).uci()!=answer)
        labels.append({tag:wrong.get(tag,chess.Board(targets[tag][0]).san(
            chess.Move.from_uci(targets[tag][1]))) for tag in ('06O8q','06dkb')})
    return test,labels


def exact(path,keys,rows):
    data=load(path)
    require(data['sample']==keys['sample_sha256'])
    outcomes=[]
    for n in ('4000','20000'):
        batch=data['answers'][n]
        moves=batch['moves'].split()
        require(0<batch['nodes']<=int(n)*len(rows))
        hits=set()
        by_group=Counter()
        for i,(move,row) in enumerate(zip(moves,rows,strict=True)):
            b,key,_=diagram(row)
            if b.parse_uci(move)==key:
                hits.add(i)
                by_group[group(row)]+=1
        outcomes.append((hits,dict(sorted(by_group.items()))))
    return data['engine'],outcomes


def opening(path,expected,positions):
    data=load(path)
    require(data['engine']==expected)
    answers=[]
    for (index,b,prior),entry in zip(positions,data['results'],strict=True):
        require(entry['index']==index and b.fen()==entry['fen'] and entry['options']==saving(b)[1])
        line=[]
        for n,item in zip((150000,600000,2400000),entry['probes'],strict=True):
            check(b,item,n)
            require(item['used']<=n)
            line.append(item['choice'])
        answers.append(line)
    return answers


def changes(base,new):
    return dict(gained=sorted(new-base),lost=sorted(base-new))


def rank(folder):
    keys=load(HERE/'keys.json')
    rows=[bytes.fromhex(row) for row in keys['keys']]
    require(sha256(b''.join(rows)).hexdigest()==keys['sample_sha256'])
    require(len(rows)==len(set(rows))==keys['sample']==sum(min(128,v) for v in keys['classes'].values()))
    require(Counter(group(row) for row in rows)=={key:min(128,n) for key,n in keys['classes'].items()})
    require(keys['exercises']==sum(keys['classes'].values())==keys['total']['only_win']+keys['total']['only_draw'])
    require(keys['prior']==load(LIFTS/'check.json')['exercises'] and
            keys['prior']+keys['exercises']==keys['cumulative'])
    known=load(LIFTS/'screen.json')['engines']
    positions=list(cases())
    require([i for i,_,_ in positions]==[56,132])
    results={}
    exact_hits={}
    ordinary_misses={}
    digests=set()
    for idx,label in enumerate(LABELS):
        bench,regression=benchmark((LIFTS if idx<2 else folder)/f'bench-{label}.json')
        engine,classes=exact(folder/f'exact-{label}.json',keys,rows)
        require(engine==bench['engine'] and engine not in digests)
        digests.add(engine)
        if idx<2:
            require(engine==known[idx])
        choices=opening(folder/f'early-{label}.json',engine,positions)
        if idx<2:
            for (_,_,prior),line in zip(positions,choices,strict=True):
                require(line[:2]==[r['choice'] for r in prior['probes'][idx]])
        exact_hits[label]=[hit for hit,groups in classes]
        ordinary_misses[label]=[set(bench['benchmark'][n]['missed']) for n in ('10000','20000')]
        results[label]=dict(binary=engine,ordinary=[1279-len(w) for w in ordinary_misses[label]],
                            exact=[len(h) for h in exact_hits[label]],regression=regression,
                            early=choices,by_group=[groups for _,groups in classes])
    def score(name):
        row=results[name]
        return sum(row['ordinary']),row['exact'][1],row['exact'][0]
    selected=max(LABELS[2:],key=score)
    comparison={}
    for label in LABELS[:2]:
        a,b=ordinary_misses[selected],ordinary_misses[label]
        c,d=exact_hits[label],exact_hits[selected]
        comparison[label]=dict(ordinary=[changes(u,v) for u,v in zip(a,b,strict=True)],
                               exact=[changes(u,v) for u,v in zip(c,d,strict=True)])
    return dict(selected=selected,results=results,changes=comparison)


if __name__=='__main__':
    print(json.dumps(rank(Path(sys.argv[1])),indent=2))
