"""Fixed decisions, paired CPU-time screen and independent confirmation."""
from contextlib import ExitStack
from ctypes import CDLL, byref, c_int
import json
import os
from pathlib import Path
import re
from statistics import median
import sys
import time
import chess.pgn
import numpy as np
from build import ARMS, HERE, PREV, digest, load, require
sys.path.insert(0, str(HERE.parent/'dispatch'))
from probe import Engine, check, fingerprint

CONTROL=load(PREV/'screen.json')
NAMES=['base',*ARMS]
STEPS={'screen':'leaves','confirm':'rootcost'}
LIMIT=100000


def save(name, obj):
    with (HERE/name).open('x') as stream:
        print(json.dumps(obj,separators=(',',':')),file=stream)


def corpus(stage):
    if stage=='fixed':
        path=HERE.parent/'rookrace/development.pgn'
        require(digest(path)==CONTROL['book'])
        with path.open() as stream:
            for i in range(184):
                g=chess.pgn.read_game(stream)
                require(g and not g.errors and int(g.headers['Round'])==i+1)
                b=g.end().board()
                require(b.ply()==16)
                yield b
        return
    folder=HERE.parent/STEPS[stage]
    tag=folder.name+'-external'
    path=folder/(tag+'.pgn')
    require(digest(path)==load(folder/'matches.json')[tag]['pgn_sha256'])
    with path.open() as stream:
        for i in range(24):
            g=chess.pgn.read_game(stream)
            require(g and not g.errors)
            white=g.headers['White'].startswith('gma-engine-')
            require(white==(i%4 in (0,3)))
            b=g.board()
            for move in list(g.mainline_moves())[:24 if white else 25]:
                b.push(move)
            require(b.ply()==(24 if white else 25) and b.turn==white)
            if i%2==0:
                opening=b.move_stack[:16]
            require(opening==b.move_stack[:16])
            yield b
        require(chess.pgn.read_game(stream) is None)


def clock(e):
    ident=c_int()
    require(CDLL(None).clock_getcpuclockid(e.p.pid, byref(ident))==0)
    return lambda: time.clock_gettime_ns(ident.value)


def order(names):
    for r in range(4):
        for i in range(24):
            for j in range(len(names)):
                yield r,i,names[(i+r+j)%len(names)]


def sources(parent,work):
    return {'base':parent,'both':work/'trial',**{n:work/n/'trial' for n in ARMS[:2]}}


def binary(folder):
    return folder/'target/release/uci'


def metadata(crates):
    info={}
    for name in NAMES:
        p=crates[name]
        info[name]=dict(engine=digest(binary(p)),movegen=digest(p/'src/movegen.rs'),
                        search=digest(p/'src/search.rs'))
        if name=='base':
            require(info[name]['engine']==CONTROL['engines'][3])
            continue
        log=(p.parent/'build.log').read_text()
        require('warning:' not in log and 'FAILED' not in log and 'Finished ' in log)
        tests=sorted(re.findall(r'^test (\S+) \.\.\. ok$', log,flags=re.M))
        require({'start','kiwipete'}<=set(tests))
        require(sum(map(int,re.findall(r'test result: ok\. (\d+) passed',log)))==len(tests))
        count=int(re.search(r'ordered tactical lists checked\D*(\d+)',log)[1])
        info[name].update(tests=tests,lists=count,clippy=True)
    require(len(set(d['engine'] for d in info.values()))==4)
    return info


def validate_lines(data,boards,limit):
    require(data['inputs']==fingerprint(boards))
    for b,line in zip(boards,data['lines'],strict=True):
        check(b,line)
        require(0<line[0]<=limit and line[1]>0)


def fixed(crates):
    info=metadata(crates)
    boards=list(corpus('fixed'))
    lines=[]
    for name in NAMES:
        with Engine(binary(crates[name])) as e:
            for i,b in enumerate(boards):
                e.reset()
                line,_=e.go(b,'nodes 12000')
                if name=='base':
                    lines.append(line)
                require(line==lines[i])
        print('verified',name,len(lines),flush=True)
    data=dict(inputs=fingerprint(boards),lines=lines,builds=info)
    validate_lines(data,boards,12000)
    save('fixed.json',data)


def names_for(stage):
    if stage=='screen':
        return NAMES
    chosen=load(HERE/'selection.json')
    require(chosen==selection())
    return ['base',chosen['winner']]


def measure(stage,crates):
    names=names_for(stage)
    boards=list(corpus(stage))
    require(metadata(crates)==load(HERE/'fixed.json')['builds'])
    lines=[]
    timings=[]
    with ExitStack() as stack:
        engines={n:stack.enter_context(Engine(binary(crates[n]))) for n in names}
        clocks={n:clock(e) for n,e in engines.items()}
        for e in engines.values():
            e.go(chess.Board(),'nodes 12000')
        for r,i,n in order(names):
            e=engines[n]
            e.reset()
            start=time.monotonic_ns()
            before=clocks[n]()
            line,_=e.go(boards[i],f'nodes {LIMIT}')
            used=clocks[n]()-before
            wall=time.monotonic_ns()-start
            if len(lines)==i:
                lines.append(line)
            require(lines[i]==line)
            timings.append([r,i,n,used,wall])
    record=dict(cpu=6,nodes=LIMIT,fixed=digest(HERE/'fixed.json'),inputs=fingerprint(boards),
                lines=lines,timings=timings)
    validate(stage,record)
    save(stage+'.json',record)


def summarize(values,names):
    pairs=np.array([[sum(values[r,i,n] for r in range(4)) for n in names] for i in range(24)])
    totals=pairs.sum(axis=0)
    draws=np.random.default_rng(3872).integers(0,12,(10000,12))
    boot=pairs.reshape(12,2,len(names)).sum(axis=1)[draws].sum(axis=1)
    result={}
    for j,n in enumerate(names[1:],1):
        ratios=pairs[:,j]/pairs[:,0]
        result[n]=dict(ratio=float(totals[j]/totals[0]),faster=int((ratios<1).sum()),
                       median=median(ratios),ci95=np.quantile(boot[:,j]/boot[:,0],[.025,.975]).tolist())
    return dict(ns=dict(zip(names,totals.tolist())),vs_base=result)


def validate(stage,record):
    names=names_for(stage)
    require(record['cpu']==6 and record['nodes']==LIMIT and record['fixed']==digest(HERE/'fixed.json'))
    validate_lines(record,list(corpus(stage)),LIMIT)
    cpu,wall={},{}
    for key,row in zip(order(names),record['timings'],strict=True):
        require(tuple(row[:3])==key and len(row)==5 and min(row[3:])>0)
        cpu[key],wall[key]=row[3:]
    return dict(requests=len(cpu),cpu=summarize(cpu,names),wall=summarize(wall,names))


def selection():
    result=validate('screen',load(HERE/'screen.json'))
    return dict(winner=min(ARMS,key=lambda n:(result['cpu']['ns'][n],n)),
                screen=digest(HERE/'screen.json'),summary=result)


def verdict():
    data=load(HERE/'fixed.json')
    validate_lines(data,list(corpus('fixed')),12000)
    require(data['builds']['base']['engine']==CONTROL['engines'][3])
    chosen=selection()
    require(chosen==load(HERE/'selection.json'))
    result=validate('confirm',load(HERE/'confirm.json'))
    name=chosen['winner']
    a,b=[d['cpu']['vs_base'][name] for d in (chosen['summary'],result)]
    passed=all(x['ratio']<=.99 and x['median']<1 for x in (a,b)) and b['ci95'][1]<1
    return dict(winner=name,advance=bool(passed),summary=result,confirm=digest(HERE/'confirm.json'),
                selection=digest(HERE/'selection.json'))


if __name__=='__main__':
    if sys.argv[1:]==['--audit']:
        require(verdict()==load(HERE/'verdict.json'))
        print(json.dumps(verdict()))
    else:
        require(os.sched_getaffinity(0)=={6})
        folders=sources(*map(Path,sys.argv[2:]))
        if sys.argv[1]=='screen':
            fixed(folders)
            measure('screen',folders)
            save('selection.json',selection())
            print(json.dumps(selection()))
        elif sys.argv[1]=='confirm':
            measure('confirm',folders)
            save('verdict.json',verdict())
            print(json.dumps(verdict()))
        else:
            raise ValueError('stage')
