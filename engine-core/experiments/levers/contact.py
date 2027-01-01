"""Isolate additional contact evaluation on the parent with the same probes."""
import json
import re
import sys
from pathlib import Path

import chess.engine
from branches_cf import HERE, OLD, PARENT, BUDGETS, audit, positions, load, digest, child, require, search, configure, check, run
from selection import diff, BENCH
from contrast import steps, LIMIT, audit as trace

WIDE=2400000


def extra(r):
    known=load(HERE/'evaluation.json')['rows']
    tests=[]
    for (b,info),v,book in zip(positions(),r['rows'],known,strict=True):
        require(v['game']==book['game']==info['game'])
        moves=[x['choice'] for x in v['root']]
        missing=sorted(set(moves)-set(book['scores']))
        tests.append((b,moves,book,missing))
    return tests


def collect(d,exe,ref):
    result=run(exe)
    require(result['engine']!=PARENT and digest(ref)==load(OLD/'verified.json')['sha256'])
    left=[]
    right=[]
    with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()),timeout=120) as cf, \
            chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=120) as sf:
        configure(cf)
        require(configure(sf,True)==load(OLD/'verified.json')['reference'])
        for b,moves,book,missing in extra(result):
            left.append([search(sf,b,WIDE,m) for m in missing])
            if book['game']==19:
                forced={m:[search(cf,child(b,m),n) for n in BUDGETS] for m in ('Nf6','b5')}
        for b,meta in steps():
            right.append(search(cf,b,LIMIT))
    logs=(d/'contact.log').read_text()
    count=sum(map(int,re.findall(r'test result: ok\. (\d+) passed',logs)))
    require(count==74 and '0 passed; 2 failed' in logs and 'Finished `dev`' in logs)
    require(result['engine'] in logs and digest(HERE/'contact.rs') in logs)
    return dict(build=result['engine'],tests=count,code=digest(HERE/'contact.rs'),
                plan=digest(HERE/'CONTACT.md'),trial=result,extra=left,branches=forced,trace=right)


def review(d):
    raw=load(d/'contact.json')
    bench=load(d/'bench-contact.json')
    require(raw['build']==bench['engine']==raw['trial']['engine'])
    require(raw['code']==digest(HERE/'contact.rs') and raw['plan']==digest(HERE/'CONTACT.md'))
    audit(raw['trial'])
    blocks=[]
    for (b,moves,book,missing),lines in zip(extra(raw['trial']),raw['extra'],strict=True):
        require(missing==[x['choice'] for x in lines])
        known=book['scores'].copy()
        for line in lines:
            check(b,line,WIDE)
            known[line['choice']]=line['score']
        require(max(abs(x) for x in known.values())<9000)
        wanted=book['reference']
        blocks.append(dict(game=book['game'],moves=moves,reference=wanted,
                           gap=[known[wanted]-known[m] for m in moves]))
        if book['game']==19:
            forced={}
            original=next(x for x in load(HERE/'screen.json')['parent'] if x['game']==19)
            for m in ('Nf6','b5'):
                lines=raw['branches'][m]
                for l,n in zip(lines,BUDGETS,strict=True):
                    check(child(b,m),l,n)
                    require(l['used']<=n)
                forced[m]=dict(before=original['forced'][m],after=[-x['score'] for x in lines])
    old=load(HERE/'contrast.json')
    trace(old)
    scores=[]
    for (b,meta),prev,v in zip(steps(),old['rows'],raw['trace'],strict=True):
        check(b,v,LIMIT)
        require(v['used']<=LIMIT)
        scores.append(dict(game=meta['game'],line=meta['first'],move=meta['last'],
                           before=prev['trial']['score']*meta['sign'],after=v['score']*meta['sign'],
                           reference=prev['reference']['score']*meta['sign']))
    require(len(scores)==34)
    errors={key:sum(abs(x[key]-x['reference']) for x in scores) for key in ['before','after']}
    stats=diff(load(BENCH),bench)
    return dict(fixed=stats['changes'],branches=forced,seven=blocks,
                gap_sum=[sum(x['gap'][i] for x in blocks) for i in range(3)],
                positions=len(scores),sum_absolute_difference=errors,trace=scores)


if __name__=='__main__':
    d=Path(sys.argv[1])
    out=review(d) if sys.argv[2]=='--audit' else collect(d,*map(Path,sys.argv[2:]))
    print(json.dumps(out,indent=2))
